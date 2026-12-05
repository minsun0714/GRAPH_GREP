import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import type { Message } from '@/types/api'
import type { Message as PrismaMessage } from '@prisma/client'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 100

const ListQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
})

function messageToDto(m: PrismaMessage): Message {
  return {
    id: m.id,
    sessionId: m.sessionId,
    role: m.role as 'user' | 'assistant',
    content: m.content,
    createdAt: m.createdAt.toISOString(),
  }
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: '인증 필요', code: 'UNAUTHENTICATED' }, { status: 401 })
  }
  const userId = session.user.id
  const { id: sessionId } = await params

  const url = new URL(req.url)
  const parsed = ListQuerySchema.safeParse(Object.fromEntries(url.searchParams))
  if (!parsed.success) {
    return NextResponse.json({ error: '잘못된 요청', code: 'VALIDATION_ERROR' }, { status: 400 })
  }
  const { cursor, limit } = parsed.data

  // 세션 소유권 확인
  const ls = await prisma.learningSession
    .findFirst({ where: { id: sessionId, userId }, select: { id: true } })
    .catch(() => null)
  if (!ls) {
    return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
  }

  // cursor: 가장 오래된 메시지의 { createdAt, id } — 그보다 이전 메시지를 조회
  let cursorWhere: object | undefined
  if (cursor) {
    try {
      const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf-8'))
      cursorWhere = {
        OR: [
          { createdAt: { lt: new Date(decoded.createdAt) } },
          { createdAt: new Date(decoded.createdAt), id: { lt: decoded.id } },
        ],
      }
    } catch {
      return NextResponse.json({ error: '잘못된 커서', code: 'INVALID_CURSOR' }, { status: 400 })
    }
  }

  try {
    // 최신 페이지부터: DESC로 limit+1개 조회 후 ASC로 뒤집기
    const rows = await prisma.message.findMany({
      where: { sessionId, ...(cursorWhere ?? {}) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    })

    const hasMore = rows.length > limit
    const page = rows.slice(0, limit).reverse() // 페이지 내부 ASC
    const oldest = page[0]
    const nextCursor =
      hasMore && oldest
        ? Buffer.from(
            JSON.stringify({ createdAt: oldest.createdAt.toISOString(), id: oldest.id })
          ).toString('base64url')
        : null

    return NextResponse.json(
      { data: page.map(messageToDto), page: { nextCursor } },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err) {
    console.error('[GET /api/sessions/:id/messages] DB error:', err)
    return NextResponse.json({ error: '서버 오류', code: 'INTERNAL_ERROR' }, { status: 500 })
  }
}
