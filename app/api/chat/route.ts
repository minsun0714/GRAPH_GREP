import { NextResponse } from 'next/server'
import { z } from 'zod'
import { streamText, generateText } from 'ai'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { getModel } from '@/lib/ai/provider'
import { CHAT_SYSTEM_PROMPT, TITLE_GENERATION_PROMPT } from '@/lib/ai/prompts/chat'
import {
  checkIdempotency,
  storeIdempotencyResult,
  reserveIdempotencyKey,
  hashBody,
  getIdempotencyKey,
} from '@/lib/idempotency'
import { cookies } from 'next/headers'
import { hashDraftToken, DRAFT_COOKIE } from '@/lib/draft-token'
import type { Generation } from '@/types/api'
import type { LearningSession, Message } from '@prisma/client'

const MAX_CONTEXT_MESSAGES = 40 // 컨텍스트 한도: 20턴
const STALE_STREAMING_MS = 5 * 60 * 1000 // 5분 초과 streaming → stale 처리

const NormalSendSchema = z.object({
  sessionId: z.string().optional(),
  userMessage: z.string().trim().min(1).max(10000),
})

const DraftSendSchema = z.object({
  draftId: z.string(),
})

const RetrySendSchema = z.object({
  sessionId: z.string(),
  retryOfGenerationId: z.string(),
})

type ChatBody =
  | { type: 'normal'; sessionId?: string; userMessage: string }
  | { type: 'draft'; draftId: string }
  | { type: 'retry'; sessionId: string; retryOfGenerationId: string }

function parseBody(raw: unknown): ChatBody | null {
  const retry = RetrySendSchema.safeParse(raw)
  if (retry.success) return { type: 'retry', ...retry.data }

  const draft = DraftSendSchema.safeParse(raw)
  if (draft.success) return { type: 'draft', ...draft.data }

  const normal = NormalSendSchema.safeParse(raw)
  if (normal.success) return { type: 'normal', ...normal.data }

  return null
}

function generationToDto(g: {
  id: string
  sessionId: string
  userMessageId: string
  assistantMessageId: string | null
  status: string
  errorCode: string | null
  createdAt: Date
  updatedAt: Date
}): Generation {
  return {
    id: g.id,
    sessionId: g.sessionId,
    userMessageId: g.userMessageId,
    assistantMessageId: g.assistantMessageId,
    status: g.status as Generation['status'],
    errorCode: g.errorCode,
    createdAt: g.createdAt.toISOString(),
    updatedAt: g.updatedAt.toISOString(),
  }
}

function sse(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
}

function ssePing(): string {
  return ': ping\n\n'
}

async function loadHistory(
  sessionId: string
): Promise<{ role: 'user' | 'assistant'; content: string }[]> {
  const messages = await prisma.message.findMany({
    where: { sessionId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: MAX_CONTEXT_MESSAGES,
  })
  return messages.map((m: Message) => ({
    role: m.role as 'user' | 'assistant',
    content: m.content,
  }))
}

async function generateTitle(
  sessionId: string,
  userMessage: string,
  assistantMessage: string
): Promise<void> {
  try {
    const session = await prisma.learningSession.findUnique({ where: { id: sessionId } })
    if (!session || session.titleUserEdited) return
    if (session.title !== '새 대화') return

    const { text } = await generateText({
      model: getModel('extract'),
      prompt: TITLE_GENERATION_PROMPT(userMessage, assistantMessage),
      maxOutputTokens: 60,
    })

    const title = text.trim().slice(0, 100)
    if (!title) return

    await prisma.learningSession.updateMany({
      where: { id: sessionId, titleUserEdited: false },
      data: { title },
    })
  } catch (err) {
    console.error('[generateTitle] error:', err)
  }
}

export async function POST(req: Request) {
  const authSession = await auth()
  if (!authSession?.user?.id) {
    return NextResponse.json({ error: '인증 필요', code: 'UNAUTHENTICATED' }, { status: 401 })
  }
  const userId = authSession.user.id

  const idempKey = getIdempotencyKey(req)
  if (!idempKey) {
    return NextResponse.json(
      { error: 'Idempotency-Key 헤더 필수', code: 'VALIDATION_ERROR' },
      { status: 400 }
    )
  }

  let rawBody: unknown
  try {
    rawBody = await req.json()
  } catch {
    return NextResponse.json({ error: '잘못된 요청', code: 'VALIDATION_ERROR' }, { status: 400 })
  }

  const chatBody = parseBody(rawBody)
  if (!chatBody) {
    return NextResponse.json({ error: '잘못된 요청', code: 'VALIDATION_ERROR' }, { status: 400 })
  }

  const bh = hashBody(rawBody)
  let idempResult
  try {
    idempResult = await checkIdempotency({
      userId,
      method: 'POST',
      path: '/api/chat',
      key: idempKey,
      bodyHash: bh,
    })
  } catch (err) {
    console.error('[POST /api/chat] idempotency check error:', err)
    idempResult = { status: 'new' as const }
  }

  if (idempResult.status === 'conflict') {
    return NextResponse.json(
      { error: '동일 키로 다른 요청이 존재합니다', code: 'IDEMPOTENCY_CONFLICT' },
      { status: 409 }
    )
  }

  // chat 재호출: 현재 generation 상태를 DB에서 조회해 반환
  if (idempResult.status === 'replay') {
    const ref = idempResult.resourceRef as { id: string } | null
    const currentGen = ref?.id
      ? await prisma.generation.findFirst({ where: { id: ref.id, userId } }).catch(() => null)
      : null
    if (!currentGen) {
      return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
    }
    return NextResponse.json(
      { data: generationToDto(currentGen), replayed: true },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  }

  // draft 전송 처리
  if (chatBody.type === 'draft') {
    return handleDraftChat(req, userId, chatBody.draftId, idempKey, bh)
  }

  // retry 처리
  if (chatBody.type === 'retry') {
    return handleRetryChat(userId, chatBody.sessionId, chatBody.retryOfGenerationId, idempKey, bh)
  }

  // 일반 전송
  return handleNormalChat(userId, chatBody.sessionId, chatBody.userMessage, idempKey, bh)
}

async function handleDraftChat(
  req: Request,
  userId: string,
  draftId: string,
  idempKey: string,
  bh: string
): Promise<Response> {
  const cookieStore = await cookies()
  const tokenRaw = cookieStore.get(DRAFT_COOKIE)?.value
  if (!tokenRaw) {
    return NextResponse.json({ error: '초안 없음', code: 'DRAFT_NOT_FOUND' }, { status: 404 })
  }

  const tokenHash = hashDraftToken(tokenRaw)

  // 원자적 초안 접수: sent인 초안은 기존 delivery 반환
  const result = await prisma.$transaction(async (tx) => {
    const draft = await tx.draft.findFirst({
      where: { id: draftId, tokenHash, expiresAt: { gt: new Date() } },
    })
    if (!draft) return { error: 'DRAFT_NOT_FOUND' as const }

    if (draft.status === 'sent' && draft.delivery) {
      return {
        replay: draft.delivery as {
          sessionId: string
          userMessageId: string
          generationId: string
        },
      }
    }
    if (draft.status === 'sent') {
      return { error: 'DRAFT_NOT_FOUND' as const }
    }

    // 새 세션 + 사용자 메시지 + generation 생성
    const ls = await tx.learningSession.create({ data: { userId } })
    const userMsg = await tx.message.create({
      data: { sessionId: ls.id, role: 'user', content: draft.question },
    })
    const gen = await tx.generation.create({
      data: { sessionId: ls.id, userId, userMessageId: userMsg.id, status: 'queued' },
    })

    // 세션 activeGenerationId 설정
    await tx.learningSession.update({
      where: { id: ls.id },
      data: { activeGenerationId: gen.id },
    })

    // 초안 귀속 + sent 변경
    const delivery = { sessionId: ls.id, userMessageId: userMsg.id, generationId: gen.id }
    await tx.draft.update({
      where: { id: draft.id },
      data: { status: 'sent', userId, delivery },
    })

    return { created: { ls, userMsg, gen, delivery } }
  })

  if ('error' in result) {
    return NextResponse.json({ error: '초안 없음', code: 'DRAFT_NOT_FOUND' }, { status: 404 })
  }

  if ('replay' in result) {
    // 중복 콜백: 기존 generation으로 SSE를 replay할 수 없으므로 JSON 반환
    const replay = result.replay
    const existingGen = await prisma.generation
      .findUnique({ where: { id: replay!.generationId } })
      .catch(() => null)
    if (existingGen) {
      const dto = generationToDto(existingGen)
      await storeIdempotencyResult({
        userId,
        method: 'POST',
        path: '/api/chat',
        key: idempKey,
        bodyHash: bh,
        resourceRef: dto,
      }).catch(() => {})
      return NextResponse.json(
        { data: dto, replayed: true },
        { headers: { 'Cache-Control': 'no-store' } }
      )
    }
    return NextResponse.json({ error: '초안 없음', code: 'DRAFT_NOT_FOUND' }, { status: 404 })
  }

  const { ls, userMsg, gen } = result.created
  return streamGenerationResponse({ userId, ls, userMsg, gen, idempKey, bh })
}

async function handleRetryChat(
  userId: string,
  sessionId: string,
  retryOfGenerationId: string,
  idempKey: string,
  bh: string
): Promise<Response> {
  const ls = await prisma.learningSession.findFirst({ where: { id: sessionId, userId } })
  if (!ls) {
    return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
  }

  // 재시도 대상 generation 확인
  const targetGen = await prisma.generation.findUnique({ where: { id: retryOfGenerationId } })
  if (!targetGen || targetGen.sessionId !== sessionId || targetGen.userId !== userId) {
    return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
  }

  if (!['failed', 'cancelled'].includes(targetGen.status)) {
    return NextResponse.json(
      { error: '재시도할 수 없는 상태입니다', code: 'INVALID_RETRY_TARGET' },
      { status: 422 }
    )
  }

  // 해당 세션의 가장 최근 사용자 메시지를 재사용
  const userMsg = await prisma.message.findFirst({
    where: { id: targetGen.userMessageId, sessionId },
  })
  if (!userMsg) {
    return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
  }

  // 동시 생성 제한 (5분 초과 streaming은 stale로 간주)
  if (ls.activeGenerationId) {
    const activeGen = await prisma.generation.findUnique({ where: { id: ls.activeGenerationId } })
    if (activeGen && ['queued', 'streaming'].includes(activeGen.status)) {
      const isStale = Date.now() - activeGen.updatedAt.getTime() > STALE_STREAMING_MS
      if (!isStale) {
        return NextResponse.json(
          {
            error: '답변을 생성하고 있어요. 완료 후 다시 시도해 주세요.',
            code: 'GENERATION_IN_PROGRESS',
            details: { generationId: ls.activeGenerationId },
          },
          { status: 409 }
        )
      }
      await prisma
        .$transaction(async (tx) => {
          await tx.generation.update({
            where: { id: activeGen.id },
            data: { status: 'failed', errorCode: 'STALE_STREAMING' },
          })
          await tx.learningSession.update({
            where: { id: ls.id },
            data: { activeGenerationId: null },
          })
        })
        .catch(() => {})
    }
  }

  // 새 generation 생성
  const gen = await prisma.$transaction(async (tx) => {
    const newGen = await tx.generation.create({
      data: { sessionId, userId, userMessageId: userMsg.id, status: 'queued' },
    })
    await tx.learningSession.update({
      where: { id: sessionId },
      data: { activeGenerationId: newGen.id },
    })
    return newGen
  })

  return streamGenerationResponse({ userId, ls, userMsg, gen, idempKey, bh })
}

async function handleNormalChat(
  userId: string,
  sessionId: string | undefined,
  userMessage: string,
  idempKey: string,
  bh: string
): Promise<Response> {
  // 기존 세션 소유권 확인 or 새 세션 생성
  let ls: LearningSession | null
  if (sessionId) {
    ls = await prisma.learningSession.findFirst({ where: { id: sessionId, userId } })
    if (!ls) {
      return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
    }
  } else {
    ls = null // 트랜잭션에서 생성
  }

  // 동시 생성 제한 (5분 초과 streaming은 stale로 간주)
  if (ls?.activeGenerationId) {
    const activeGen = await prisma.generation.findUnique({ where: { id: ls.activeGenerationId } })
    if (activeGen && ['queued', 'streaming'].includes(activeGen.status)) {
      const isStale = Date.now() - activeGen.updatedAt.getTime() > STALE_STREAMING_MS
      if (!isStale) {
        return NextResponse.json(
          {
            error: '답변을 생성하고 있어요. 완료 후 다시 시도해 주세요.',
            code: 'GENERATION_IN_PROGRESS',
            details: { generationId: ls.activeGenerationId },
          },
          { status: 409 }
        )
      }
      await prisma
        .$transaction(async (tx) => {
          await tx.generation.update({
            where: { id: activeGen.id },
            data: { status: 'failed', errorCode: 'STALE_STREAMING' },
          })
          await tx.learningSession.update({
            where: { id: ls.id },
            data: { activeGenerationId: null },
          })
        })
        .catch(() => {})
    }
  }

  // 메시지 + generation 원자적 생성
  const result = await prisma.$transaction(async (tx) => {
    const session = ls
      ? await tx.learningSession.findFirst({ where: { id: ls.id } })
      : await tx.learningSession.create({ data: { userId } })

    if (!session) return null

    // 세션이 삭제된 경우 대비 (race)
    const userMsg = await tx.message.create({
      data: { sessionId: session.id, role: 'user', content: userMessage },
    })

    const gen = await tx.generation.create({
      data: { sessionId: session.id, userId, userMessageId: userMsg.id, status: 'queued' },
    })

    await tx.learningSession.update({
      where: { id: session.id },
      data: { activeGenerationId: gen.id },
    })

    return { session, userMsg, gen }
  })

  if (!result) {
    return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
  }

  return streamGenerationResponse({
    userId,
    ls: result.session,
    userMsg: result.userMsg,
    gen: result.gen,
    idempKey,
    bh,
  })
}

async function streamGenerationResponse(params: {
  userId: string
  ls: LearningSession
  userMsg: Message
  gen: {
    id: string
    sessionId: string
    userMessageId: string
    assistantMessageId: string | null
    status: string
    errorCode: string | null
    createdAt: Date
    updatedAt: Date
  }
  idempKey: string
  bh: string
}): Promise<Response> {
  const { userId, ls, userMsg, gen, idempKey, bh } = params
  const encoder = new TextEncoder()

  // 원자적 멱등성 선점 (create, 경합 시 P2002)
  const reserved = await reserveIdempotencyKey({
    userId,
    method: 'POST',
    path: '/api/chat',
    key: idempKey,
    bodyHash: bh,
    resourceRef: generationToDto(gen),
  }).catch(() => true) // DB 오류는 선점 성공으로 간주해 스트림 계속

  if (!reserved) {
    // 경합 패배: 직전에 만든 generation을 취소하고 기존 generation 반환
    await prisma
      .$transaction(async (tx) => {
        await tx.generation.update({
          where: { id: gen.id },
          data: { status: 'cancelled', errorCode: 'DUPLICATE_REQUEST' },
        })
        await tx.learningSession.update({
          where: { id: ls.id },
          data: { activeGenerationId: null },
        })
      })
      .catch(() => {})

    const winner = await prisma.idempotencyKey
      .findUnique({
        where: {
          userId_method_path_key: { userId, method: 'POST', path: '/api/chat', key: idempKey },
        },
      })
      .catch(() => null)
    const ref = winner?.resourceRef as { id: string } | null
    const currentGen = ref?.id
      ? await prisma.generation.findFirst({ where: { id: ref.id, userId } }).catch(() => null)
      : null
    if (currentGen) {
      return NextResponse.json(
        { data: generationToDto(currentGen), replayed: true },
        { headers: { 'Cache-Control': 'no-store' } }
      )
    }
    return NextResponse.json({ error: '중복 요청', code: 'IDEMPOTENCY_CONFLICT' }, { status: 409 })
  }

  const stream = new ReadableStream({
    async start(controller) {
      // enqueue 실패(연결 단절)는 무시 — DB 작업은 계속 진행
      const tryEnqueue = (s: string) => {
        try {
          controller.enqueue(encoder.encode(s))
        } catch {
          /* client disconnected */
        }
      }

      // accepted 이벤트
      tryEnqueue(
        sse('accepted', { sessionId: ls.id, generationId: gen.id, userMessageId: userMsg.id })
      )

      // generation → streaming 상태로
      await prisma.generation
        .update({ where: { id: gen.id }, data: { status: 'streaming' } })
        .catch(() => {})

      let fullText = ''
      let seq = 0
      let streamError: Error | null = null
      let heartbeatInterval: ReturnType<typeof setInterval> | null = null

      try {
        const history = await loadHistory(ls.id)
        const contextMessages = history.map((m) => ({ role: m.role, content: m.content }))

        // 컨텍스트 한도 초과 확인
        if (contextMessages.length > MAX_CONTEXT_MESSAGES) {
          tryEnqueue(
            sse('failed', {
              generationId: gen.id,
              code: 'CONTEXT_LIMIT_EXCEEDED',
              message: '대화가 너무 길어졌습니다. 새 대화를 시작해 주세요.',
            })
          )
          await prisma
            .$transaction(async (tx) => {
              await tx.generation.update({
                where: { id: gen.id },
                data: { status: 'failed', errorCode: 'CONTEXT_LIMIT_EXCEEDED' },
              })
              await tx.learningSession.update({
                where: { id: ls.id },
                data: { activeGenerationId: null },
              })
            })
            .catch(() => {})
          controller.close()
          return
        }

        const result = streamText({
          model: getModel('chat'),
          system: CHAT_SYSTEM_PROMPT,
          messages: contextMessages,
        })

        heartbeatInterval = setInterval(() => tryEnqueue(ssePing()), 30000)

        for await (const chunk of result.textStream) {
          seq++
          fullText += chunk
          tryEnqueue(sse('delta', { generationId: gen.id, seq, text: chunk }))
        }
      } catch (err) {
        streamError = err instanceof Error ? err : new Error(String(err))
        console.error('[POST /api/chat] stream error:', streamError)
      } finally {
        if (heartbeatInterval) {
          clearInterval(heartbeatInterval)
          heartbeatInterval = null
        }
      }

      if (streamError) {
        await prisma
          .$transaction(async (tx) => {
            const current = await tx.generation.findUnique({
              where: { id: gen.id },
              select: { status: true },
            })
            if (current?.status === 'streaming') {
              await tx.generation.update({
                where: { id: gen.id },
                data: { status: 'failed', errorCode: 'AI_UNAVAILABLE' },
              })
              await tx.learningSession.update({
                where: { id: ls.id },
                data: { activeGenerationId: null },
              })
            }
          })
          .catch(() => {})
        tryEnqueue(
          sse('failed', {
            generationId: gen.id,
            code: 'AI_UNAVAILABLE',
            message: 'AI 응답 오류가 발생했습니다.',
          })
        )
        controller.close()
        return
      }

      // 완료: 원자적으로 assistant 메시지 저장 + generation completed
      const saveResult = await prisma
        .$transaction(async (tx) => {
          const current = await tx.generation.findUnique({
            where: { id: gen.id },
            select: { status: true },
          })
          if (current?.status !== 'streaming') return null // cancelled

          const assistantMsg = await tx.message.create({
            data: { sessionId: ls.id, role: 'assistant', content: fullText },
          })
          await tx.generation.update({
            where: { id: gen.id },
            data: { status: 'completed', assistantMessageId: assistantMsg.id },
          })
          await tx.learningSession.update({
            where: { id: ls.id },
            data: { activeGenerationId: null },
          })
          return assistantMsg
        })
        .catch(() => null)

      if (!saveResult) {
        // cancelled race: 중단 확정
        tryEnqueue(sse('cancelled', { generationId: gen.id }))
        controller.close()
        return
      }

      // Extraction starts only when the user requests conversation preparation.
      const extractionId = null

      tryEnqueue(
        sse('completed', { generationId: gen.id, assistantMessageId: saveResult.id, extractionId })
      )

      // 멱등성 완료 상태로 갱신
      const finalGen = await prisma.generation
        .findUnique({ where: { id: gen.id } })
        .catch(() => null)
      if (finalGen) {
        await storeIdempotencyResult({
          userId,
          method: 'POST',
          path: '/api/chat',
          key: idempKey,
          bodyHash: bh,
          resourceRef: generationToDto(finalGen),
        }).catch(() => {})
      }

      // 첫 번째 답변이면 제목 자동 생성 (fire-and-forget)
      const msgCount = await prisma.message.count({ where: { sessionId: ls.id } }).catch(() => 99)
      if (msgCount <= 2) {
        generateTitle(ls.id, userMsg.content, fullText).catch(() => {})
      }

      controller.close()
    },
  })

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-store',
      Connection: 'keep-alive',
    },
  })
}
