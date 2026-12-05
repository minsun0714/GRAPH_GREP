import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import {
  checkIdempotency,
  storeIdempotencyResult,
  hashBody,
  getIdempotencyKey,
} from '@/lib/idempotency'
import type { Session } from '@/types/api'
import type { LearningSession, Generation } from '@prisma/client'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 100

const ListQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
  q: z.string().max(100).optional(),
})

const CreateSessionSchema = z.object({
  title: z.string().min(1).max(100).optional(),
})

function sessionToDto(s: LearningSession, lastGen?: Pick<Generation, 'id'> | null): Session {
  return {
    id: s.id,
    title: s.title,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
    activeGenerationId: s.activeGenerationId,
    lastGenerationId: lastGen?.id ?? null,
  }
}

export async function GET(req: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: '인증 필요', code: 'UNAUTHENTICATED' }, { status: 401 })
  }
  const userId = session.user.id

  const url = new URL(req.url)
  const parsed = ListQuerySchema.safeParse(Object.fromEntries(url.searchParams))
  if (!parsed.success) {
    return NextResponse.json({ error: '잘못된 요청', code: 'VALIDATION_ERROR' }, { status: 400 })
  }
  const { cursor, limit, q } = parsed.data

  let cursorWhere: object | undefined
  if (cursor) {
    try {
      const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf-8'))
      cursorWhere = {
        OR: [
          { updatedAt: { lt: new Date(decoded.updatedAt) } },
          { updatedAt: new Date(decoded.updatedAt), id: { lt: decoded.id } },
        ],
      }
    } catch {
      return NextResponse.json({ error: '잘못된 커서', code: 'INVALID_CURSOR' }, { status: 400 })
    }
  }

  try {
    const rows = await prisma.learningSession.findMany({
      where: {
        userId,
        ...(q ? { title: { contains: q, mode: 'insensitive' } } : {}),
        ...(cursorWhere ?? {}),
      },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      include: { generations: { orderBy: { createdAt: 'desc' }, take: 1, select: { id: true } } },
    })

    const hasMore = rows.length > limit
    const data = rows.slice(0, limit)
    const lastRow = data[data.length - 1]
    const nextCursor =
      hasMore && lastRow
        ? Buffer.from(
            JSON.stringify({ updatedAt: lastRow.updatedAt.toISOString(), id: lastRow.id })
          ).toString('base64url')
        : null

    return NextResponse.json(
      { data: data.map((s) => sessionToDto(s, s.generations[0])), page: { nextCursor } },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err) {
    console.error('[GET /api/sessions] DB error:', err)
    return NextResponse.json({ error: '서버 오류', code: 'INTERNAL_ERROR' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: '인증 필요', code: 'UNAUTHENTICATED' }, { status: 401 })
  }
  const userId = session.user.id

  const idempKey = getIdempotencyKey(req)
  if (!idempKey) {
    return NextResponse.json(
      { error: 'Idempotency-Key 헤더 필수', code: 'VALIDATION_ERROR' },
      { status: 400 }
    )
  }

  let body: unknown
  try {
    body = await req.json().catch(() => ({}))
  } catch {
    body = {}
  }

  const parsed = CreateSessionSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: '잘못된 요청', code: 'VALIDATION_ERROR' }, { status: 400 })
  }

  const bh = hashBody(body)
  const idempResult = await checkIdempotency({
    userId,
    method: 'POST',
    path: '/api/sessions',
    key: idempKey,
    bodyHash: bh,
  }).catch(() => null)

  if (idempResult?.status === 'conflict') {
    return NextResponse.json(
      { error: '동일 키로 다른 요청이 존재합니다', code: 'IDEMPOTENCY_CONFLICT' },
      { status: 409 }
    )
  }
  if (idempResult?.status === 'replay') {
    return NextResponse.json(
      { data: idempResult.resourceRef as Session },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  try {
    const ls = await prisma.learningSession.create({
      data: {
        userId,
        title: parsed.data.title ?? '새 대화',
      },
    })

    const dto = sessionToDto(ls)
    await storeIdempotencyResult({
      userId,
      method: 'POST',
      path: '/api/sessions',
      key: idempKey,
      bodyHash: bh,
      resourceRef: dto,
    }).catch(() => {})

    return NextResponse.json(
      { data: dto },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err) {
    console.error('[POST /api/sessions] DB error:', err)
    return NextResponse.json({ error: '서버 오류', code: 'INTERNAL_ERROR' }, { status: 500 })
  }
}
