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

// TODO: rate limiting 필요 (Redis 등)

const CreateDraftSchema = z.object({
  question: z.string().trim().min(1, '질문을 입력해 주세요.').max(10000, '최대 10,000자'),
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

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: '잘못된 요청', code: 'VALIDATION_ERROR' }, { status: 400 })
  }

  const parsed = CreateDraftSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: '잘못된 요청', code: 'VALIDATION_ERROR', details: parsed.error.flatten() },
      { status: 400 }
    )
  }

  const cookieStore = await cookies()
  const existingToken = cookieStore.get(DRAFT_COOKIE)?.value

  if (existingToken) {
    const existingHash = hashDraftToken(existingToken)
    const existing = await prisma.draft.findUnique({ where: { tokenHash: existingHash } })
    if (existing?.status === 'pending') {
      await prisma.draft.delete({ where: { id: existing.id } })
    }
    // sent 초안은 그대로 둔다 — 새 초안과 별개로 존재
  }

  const { raw, hash } = generateDraftToken()
  const expiresAt = new Date(Date.now() + DRAFT_PENDING_TTL_SECONDS * 1000)

  const draft = await prisma.draft.create({
    data: {
      question: parsed.data.question,
      intent: parsed.data.intent,
      tokenHash: hash,
      expiresAt,
    },
  })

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
  const draft = await prisma.draft.findUnique({ where: { tokenHash } })

  if (!draft) {
    cookieStore.delete(DRAFT_COOKIE)
    return NextResponse.json({ error: '초안 없음', code: 'DRAFT_NOT_FOUND' }, { status: 404 })
  }

  if (draft.expiresAt < new Date()) {
    await prisma.draft.delete({ where: { id: draft.id } })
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
    await prisma.draft.deleteMany({ where: { tokenHash } })
    cookieStore.delete(DRAFT_COOKIE)
  }

  return new Response(null, { status: 204 })
}
