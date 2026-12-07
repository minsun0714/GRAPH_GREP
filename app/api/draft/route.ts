import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { z } from 'zod'
import { prisma } from '@/lib/db'
import {
  generateDraftToken,
  hashDraftToken,
  DRAFT_COOKIE,
  DRAFT_PENDING_TTL_SECONDS,
} from '@/lib/draft-token'
import type { Draft } from '@prisma/client'

import { consumeDraftLimit, draftRateLimitKey } from '@/lib/rate-limit'

const CreateDraftSchema = z.object({
  question: z.string().trim().min(1).max(10000),
  intent: z.enum(['send', 'restore']),
})

function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin')
  if (!origin) return false
  const url = new URL(req.url)
  return origin === `${url.protocol}//${url.host}`
}

function draftToDto(draft: Draft) {
  return {
    id: draft.id,
    question: draft.question,
    intent: draft.intent as 'send' | 'restore',
    status: draft.status as 'pending' | 'sent',
    expiresAt: draft.expiresAt.toISOString(),
    delivery: draft.delivery as {
      sessionId: string
      userMessageId: string
      generationId: string
    } | null,
  }
}

export async function POST(req: Request) {
  if (!isSameOrigin(req)) {
    return NextResponse.json({ error: '잘못된 요청', code: 'VALIDATION_ERROR' }, { status: 400 })
  }

  let limitStage = 'identity-or-configuration'
  try {
    const key = draftRateLimitKey(req)
    limitStage = 'database'
    const result = await consumeDraftLimit(key)
    if (!result.allowed)
      return NextResponse.json(
        { error: '요청이 많아요. 잠시 후 다시 시도해 주세요.', code: 'RATE_LIMITED' },
        {
          status: 429,
          headers: { 'Retry-After': String(result.retryAfter), 'Cache-Control': 'no-store' },
        }
      )
  } catch {
    // Do not log the address, token, or submitted question.
    console.error('[POST /api/draft] Request limit unavailable', { stage: limitStage })
    return NextResponse.json(
      {
        error: '지금은 질문을 저장할 수 없어요. 잠시 후 다시 시도해 주세요.',
        code: 'RATE_LIMIT_UNAVAILABLE',
      },
      { status: 503, headers: { 'Retry-After': '30', 'Cache-Control': 'no-store' } }
    )
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: '잘못된 요청', code: 'VALIDATION_ERROR' }, { status: 400 })
  }

  const parsed = CreateDraftSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: '잘못된 요청', code: 'VALIDATION_ERROR' }, { status: 400 })
  }

  const cookieStore = await cookies()
  const existingToken = cookieStore.get(DRAFT_COOKIE)?.value
  const existingHash = existingToken ? hashDraftToken(existingToken) : null

  const { raw, hash } = generateDraftToken()
  const expiresAt = new Date(Date.now() + DRAFT_PENDING_TTL_SECONDS * 1000)

  let draft: Draft
  try {
    // 트랜잭션: 삭제·생성을 원자적으로 수행. 생성 실패 시 기존 초안이 보존됨.
    draft = await prisma.$transaction(async (tx) => {
      if (existingHash) {
        // sent 초안은 건드리지 않음. pending인 경우에만 교체.
        await tx.draft.deleteMany({ where: { tokenHash: existingHash, status: 'pending' } })
      }
      return tx.draft.create({
        data: {
          question: parsed.data.question,
          intent: parsed.data.intent,
          tokenHash: hash,
          expiresAt,
        },
      })
    })
  } catch (err) {
    console.error('[POST /api/draft] DB error:', err)
    return NextResponse.json({ error: '서버 오류', code: 'INTERNAL_ERROR' }, { status: 500 })
  }

  cookieStore.set(DRAFT_COOKIE, raw, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: DRAFT_PENDING_TTL_SECONDS,
    path: '/',
  })

  return NextResponse.json(
    { data: draftToDto(draft) },
    { status: 201, headers: { 'Cache-Control': 'no-store' } }
  )
}

export async function GET() {
  const cookieStore = await cookies()
  const tokenRaw = cookieStore.get(DRAFT_COOKIE)?.value

  if (!tokenRaw) {
    return NextResponse.json({ error: '초안 없음', code: 'DRAFT_NOT_FOUND' }, { status: 404 })
  }

  const tokenHash = hashDraftToken(tokenRaw)

  let draft: Draft | null
  try {
    draft = await prisma.draft.findUnique({ where: { tokenHash } })
  } catch (err) {
    console.error('[GET /api/draft] DB error:', err)
    return NextResponse.json({ error: '서버 오류', code: 'INTERNAL_ERROR' }, { status: 500 })
  }

  if (!draft) {
    cookieStore.delete(DRAFT_COOKIE)
    return NextResponse.json({ error: '초안 없음', code: 'DRAFT_NOT_FOUND' }, { status: 404 })
  }

  if (draft.expiresAt < new Date()) {
    try {
      await prisma.draft.delete({ where: { id: draft.id } })
    } catch (err) {
      console.error('[GET /api/draft] cleanup error:', err)
    }
    cookieStore.delete(DRAFT_COOKIE)
    return NextResponse.json({ error: '초안 없음', code: 'DRAFT_NOT_FOUND' }, { status: 404 })
  }

  return NextResponse.json(
    { data: draftToDto(draft) },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}

export async function DELETE(req: Request) {
  if (!isSameOrigin(req)) {
    return NextResponse.json({ error: '잘못된 요청', code: 'VALIDATION_ERROR' }, { status: 400 })
  }

  const cookieStore = await cookies()
  const tokenRaw = cookieStore.get(DRAFT_COOKIE)?.value

  if (tokenRaw) {
    const tokenHash = hashDraftToken(tokenRaw)
    try {
      await prisma.draft.deleteMany({ where: { tokenHash } })
    } catch (err) {
      console.error('[DELETE /api/draft] DB error:', err)
      return NextResponse.json({ error: '서버 오류', code: 'INTERNAL_ERROR' }, { status: 500 })
    }
    cookieStore.delete(DRAFT_COOKIE)
  }

  // 204: API_SPEC 명시 예외 (api-routes.md 참고)
  return new Response(null, { status: 204 })
}
