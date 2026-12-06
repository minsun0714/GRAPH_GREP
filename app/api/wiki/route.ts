import { NextResponse } from 'next/server'
import { z } from 'zod'
import { topicWhere, topicFilter } from '@/lib/tags/model'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import type { WikiSummary } from '@/types/api'

const querySchema = z.object({
  tag: topicFilter,
  cursor: z.string().max(2048).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).default(''),
})
const cursorSchema = z.object({
  tag: z.string().default(''),
  createdAt: z.string().datetime(),
  id: z.string().min(1),
  userId: z.string().min(1),
  q: z.string(),
})

export async function GET(req: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: '인증 필요', code: 'UNAUTHENTICATED' }, { status: 401 })
  }
  const userId = session.user.id

  try {
    const parsed = querySchema.safeParse(Object.fromEntries(new URL(req.url).searchParams))
    if (!parsed.success)
      return NextResponse.json({ error: '잘못된 요청', code: 'VALIDATION_ERROR' }, { status: 400 })
    const { cursor, limit, q, tag } = parsed.data
    let boundary: z.infer<typeof cursorSchema> | undefined
    if (cursor) {
      try {
        const decoded = cursorSchema.safeParse(
          JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))
        )
        if (
          !decoded.success ||
          decoded.data.userId !== userId ||
          decoded.data.q !== q ||
          decoded.data.tag !== tag
        )
          throw new Error('Invalid cursor')
        boundary = decoded.data
      } catch {
        return NextResponse.json(
          { error: '잘못된 페이지 요청', code: 'VALIDATION_ERROR' },
          { status: 400 }
        )
      }
    }
    const wikis = await prisma.wiki.findMany({
      where: {
        userId,
        concept: {
          userId,
          ...topicWhere(tag),
          ...(q ? { canonicalName: { contains: q, mode: 'insensitive' } } : {}),
        },
        ...(boundary && {
          OR: [
            { createdAt: { lt: new Date(boundary.createdAt) } },
            { createdAt: new Date(boundary.createdAt), id: { lt: boundary.id } },
          ],
        }),
      },
      include: { concept: { select: { canonicalName: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    })

    const hasMore = wikis.length > limit
    const page = hasMore ? wikis.slice(0, limit) : wikis
    const last = page.at(-1)
    const nextCursor =
      hasMore && last
        ? Buffer.from(
            JSON.stringify({ createdAt: last.createdAt.toISOString(), id: last.id, userId, q, tag })
          ).toString('base64url')
        : null

    const data: WikiSummary[] = page.map((w) => ({
      id: w.id,
      conceptId: w.conceptId,
      title: w.concept.canonicalName,
      updatedAt: w.updatedAt.toISOString(),
    }))

    return NextResponse.json(
      { data, page: { nextCursor } },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err) {
    console.error('[GET /api/wiki]', err)
    return NextResponse.json({ error: '서버 오류', code: 'INTERNAL_ERROR' }, { status: 500 })
  }
}
