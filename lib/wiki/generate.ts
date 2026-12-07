import { randomUUID } from 'crypto'
import { generateObject } from 'ai'
import { getModel } from '@/lib/ai/provider'
import { prisma } from '@/lib/db'
import { WikiCreateSchema, WikiEnhanceSchema } from '@/lib/ai/schemas/wiki'
import {
  WIKI_CREATE_SYSTEM_PROMPT,
  WIKI_CREATE_USER_PROMPT,
  WIKI_ENHANCE_SYSTEM_PROMPT,
  WIKI_ENHANCE_USER_PROMPT,
} from '@/lib/ai/prompts/wiki'

function getWikiModelVersion(): string {
  return process.env.AI_EXTRACT_MODEL ?? process.env.AI_MODEL ?? 'unknown'
}

const WIKI_PROMPT_VERSION = '1.0'

const PENDING_TIMEOUT_MS = 15 * 60 * 1000
const RUNNING_TIMEOUT_MS = 5 * 60 * 1000

export async function recoverStaleWikiJobs(userId: string): Promise<void> {
  const now = new Date()
  await prisma.wikiJob
    .updateMany({
      where: {
        userId,
        OR: [
          { status: 'pending', updatedAt: { lt: new Date(now.getTime() - PENDING_TIMEOUT_MS) } },
          { status: 'running', updatedAt: { lt: new Date(now.getTime() - RUNNING_TIMEOUT_MS) } },
        ],
      },
      data: { status: 'failed', errorCode: 'STALE' },
    })
    .catch((err) => console.error('[recoverStaleWikiJobs]', err))
}

export async function runWikiJob(jobId: string): Promise<void> {
  // 1. pending → running 원자적 전환
  const updated = await prisma.wikiJob
    .updateMany({ where: { id: jobId, status: 'pending' }, data: { status: 'running' } })
    .catch(() => ({ count: 0 }))
  if (updated.count === 0) return

  const job = await prisma.wikiJob.findUnique({ where: { id: jobId } }).catch(() => null)
  if (!job) return

  const { userId, conceptId, sessionId } = job

  try {
    // 2. 삭제 감지: sessionId null(session deleted) 또는 세션·개념·계정 미존재
    if (!sessionId) {
      await markJobFailed(jobId, 'RESOURCE_DELETED')
      return
    }

    const [session, concept] = await Promise.all([
      prisma.learningSession.findFirst({ where: { id: sessionId, userId }, select: { id: true } }),
      prisma.concept.findFirst({
        where: { id: conceptId, userId },
        select: { id: true, canonicalName: true },
      }),
    ])
    if (!session || !concept) {
      await markJobFailed(jobId, 'RESOURCE_DELETED')
      return
    }

    // 3. 완료된 대화 메시지 쌍 조회
    const messagePairs = await loadMessagePairs(sessionId)
    if (messagePairs.length === 0) {
      await markJobFailed(jobId, 'NO_SOURCE_MESSAGES')
      return
    }

    // 4. 기존 위키 확인
    const existingWiki = await prisma.wiki.findFirst({
      where: { conceptId, userId },
      include: {
        sections: {
          orderBy: { order: 'asc' },
          select: { stableKey: true, heading: true, content: true },
        },
      },
    })

    if (!existingWiki) {
      await createWiki({ jobId, userId, conceptId, sessionId, concept, messagePairs })
    } else {
      await enhanceWiki({
        jobId,
        userId,
        conceptId,
        sessionId,
        concept,
        messagePairs,
        existingWiki,
      })
    }
  } catch (err) {
    console.error('[runWikiJob] error:', err)
    const isAiError =
      err instanceof Error &&
      (err.constructor.name.startsWith('AI_') || err.message.includes('AI_'))
    await markJobFailed(jobId, isAiError ? 'AI_GENERATION_FAILED' : 'INTERNAL_ERROR')
  }
}

// 모델이 반환한 sourceMessageIds 중 허용된 세션 내 assistant 메시지 ID만 추려낸다.
// stableKey UUID, 타 세션 ID, 존재하지 않는 ID를 DB 쓰기 전에 제거해 FK 위반으로 인한
// Postgres 트랜잭션 abort를 방지한다.
export function filterSourceIds(ids: string[], allowedIds: Set<string>): string[] {
  const invalid: string[] = []
  const seen = new Set<string>()
  const result: string[] = []
  for (const id of ids) {
    if (!allowedIds.has(id)) {
      invalid.push(id)
    } else if (!seen.has(id)) {
      seen.add(id)
      result.push(id)
    }
  }
  if (invalid.length > 0) {
    console.warn('[wiki] dropping invalid sourceMessageIds:', invalid)
  }
  return result
}

async function createWiki(params: {
  jobId: string
  userId: string
  conceptId: string
  sessionId: string
  concept: { canonicalName: string }
  messagePairs: Array<{ userContent: string; assistantContent: string; assistantMsgId: string }>
}) {
  const { jobId, userId, conceptId, sessionId, concept, messagePairs } = params

  const allowedMessageIds = new Set(messagePairs.map((p) => p.assistantMsgId))

  const { object } = await generateObject({
    model: getModel('extract'),
    schema: WikiCreateSchema,
    system: WIKI_CREATE_SYSTEM_PROMPT(),
    prompt: WIKI_CREATE_USER_PROMPT(concept.canonicalName, messagePairs),
  })

  await prisma.$transaction(async (tx) => {
    // 최종 유효성 검증: 삭제 경합 방지
    const [stillConcept, stillSession] = await Promise.all([
      tx.concept.findFirst({ where: { id: conceptId, userId }, select: { id: true } }),
      tx.learningSession.findFirst({ where: { id: sessionId, userId }, select: { id: true } }),
    ])
    if (!stillConcept || !stillSession) {
      throw new ResourceDeletedError()
    }

    const wiki = await tx.wiki.create({
      data: {
        userId,
        conceptId,
        aiModelVersion: getWikiModelVersion(),
        promptVersion: WIKI_PROMPT_VERSION,
      },
    })

    // 섹션 생성
    for (let i = 0; i < object.sections.length; i++) {
      const s = object.sections[i]
      const stableKey = randomUUID()
      const section = await tx.wikiSection.create({
        data: { wikiId: wiki.id, stableKey, heading: s.heading, content: s.content, order: i },
      })
      // 섹션 출처 연결 — 허용된 메시지 ID만 사용
      for (const msgId of filterSourceIds(s.sourceMessageIds, allowedMessageIds)) {
        await tx.wikiSectionSource.create({
          data: { wikiSectionId: section.id, sessionId, messageId: msgId },
        })
      }
    }

    // 위키 출처 연결
    await tx.wikiSource.upsert({
      where: { wikiId_sessionId: { wikiId: wiki.id, sessionId } },
      create: { wikiId: wiki.id, sessionId },
      update: {},
    })

    await tx.wikiJob.update({
      where: { id: jobId },
      data: { status: 'completed', result: 'created', wikiId: wiki.id },
    })
  })
}

async function enhanceWiki(params: {
  jobId: string
  userId: string
  conceptId: string
  sessionId: string
  concept: { canonicalName: string }
  messagePairs: Array<{ userContent: string; assistantContent: string; assistantMsgId: string }>
  existingWiki: {
    id: string
    sections: Array<{ stableKey: string; heading: string; content: string }>
  }
}) {
  const { jobId, userId, conceptId, sessionId, concept, messagePairs, existingWiki } = params

  const allowedMessageIds = new Set(messagePairs.map((p) => p.assistantMsgId))

  const { object } = await generateObject({
    model: getModel('extract'),
    schema: WikiEnhanceSchema,
    system: WIKI_ENHANCE_SYSTEM_PROMPT(),
    prompt: WIKI_ENHANCE_USER_PROMPT(concept.canonicalName, existingWiki.sections, messagePairs),
  })

  const result = object.hasNewContent ? 'updated' : 'unchanged'

  await prisma.$transaction(async (tx) => {
    // 최종 유효성 검증
    const [stillConcept, stillSession, stillWiki] = await Promise.all([
      tx.concept.findFirst({ where: { id: conceptId, userId }, select: { id: true } }),
      tx.learningSession.findFirst({ where: { id: sessionId, userId }, select: { id: true } }),
      tx.wiki.findFirst({ where: { id: existingWiki.id, userId }, select: { id: true } }),
    ])
    if (!stillConcept || !stillSession || !stillWiki) {
      throw new ResourceDeletedError()
    }

    if (object.hasNewContent && object.sections.length > 0) {
      // 기존 stableKey 맵
      const existingKeyMap = new Map(existingWiki.sections.map((s, i) => [s.stableKey, i]))

      // 반환된 섹션을 순서대로 반영
      const updatedSectionIds: string[] = []
      for (let i = 0; i < object.sections.length; i++) {
        const s = object.sections[i]
        if (s.stableKey && existingKeyMap.has(s.stableKey)) {
          // 기존 섹션 업데이트 (stableKey 보존)
          const updated = await tx.wikiSection.updateMany({
            where: { wikiId: existingWiki.id, stableKey: s.stableKey },
            data: { heading: s.heading, content: s.content, order: i },
          })
          if (updated.count > 0) {
            const sec = await tx.wikiSection.findFirst({
              where: { wikiId: existingWiki.id, stableKey: s.stableKey },
              select: { id: true },
            })
            if (sec) updatedSectionIds.push(sec.id)
          }
        } else {
          // 새 섹션
          const newKey = randomUUID()
          const sec = await tx.wikiSection.create({
            data: {
              wikiId: existingWiki.id,
              stableKey: newKey,
              heading: s.heading,
              content: s.content,
              order: i,
            },
          })
          updatedSectionIds.push(sec.id)
        }
        // 섹션 출처 연결 (신규 메시지) — 허용된 메시지 ID만 사용
        const sectionRecord = await tx.wikiSection.findFirst({
          where: { wikiId: existingWiki.id, stableKey: s.stableKey ?? undefined, order: i },
          select: { id: true },
        })
        if (sectionRecord) {
          for (const msgId of filterSourceIds(s.sourceMessageIds, allowedMessageIds)) {
            await tx.wikiSectionSource.upsert({
              where: {
                wikiSectionId_sessionId_messageId: {
                  wikiSectionId: sectionRecord.id,
                  sessionId,
                  messageId: msgId,
                },
              },
              create: { wikiSectionId: sectionRecord.id, sessionId, messageId: msgId },
              update: {},
            })
          }
        }
      }

      await tx.wiki.update({
        where: { id: existingWiki.id },
        data: { aiModelVersion: getWikiModelVersion(), promptVersion: WIKI_PROMPT_VERSION },
      })
    }

    // 위키 출처 연결 (unchanged도 포함)
    await tx.wikiSource.upsert({
      where: { wikiId_sessionId: { wikiId: existingWiki.id, sessionId } },
      create: { wikiId: existingWiki.id, sessionId },
      update: {},
    })

    await tx.wikiJob.update({
      where: { id: jobId },
      data: { status: 'completed', result, wikiId: existingWiki.id },
    })
  })
}

async function loadMessagePairs(sessionId: string) {
  // user 메시지는 extractionStatus가 없으므로 role별로 조건을 분리
  const messages = await prisma.message.findMany({
    where: {
      sessionId,
      role: { in: ['user', 'assistant'] },
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true, role: true, content: true },
  })

  const pairs: Array<{ userContent: string; assistantContent: string; assistantMsgId: string }> = []
  for (let i = 0; i < messages.length - 1; i++) {
    const msg = messages[i]
    const next = messages[i + 1]
    if (msg.role === 'user' && next.role === 'assistant') {
      pairs.push({
        userContent: msg.content,
        assistantContent: next.content,
        assistantMsgId: next.id,
      })
      i++ // skip the assistant message
    }
  }
  return pairs
}

async function markJobFailed(jobId: string, errorCode: string): Promise<void> {
  await prisma.wikiJob
    .updateMany({ where: { id: jobId }, data: { status: 'failed', errorCode } })
    .catch((e) => console.error('[markJobFailed]', e))
}

class ResourceDeletedError extends Error {
  constructor() {
    super('RESOURCE_DELETED')
    this.name = 'ResourceDeletedError'
  }
}
