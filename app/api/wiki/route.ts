import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import type { WikiSummary } from '@/types/api'

const QuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z
    .string()
    .optional()
    .transform((v) => Math.min(100, Math.max(1, Number(v ?? 20))))
    .pipe(z.number()),
  q: z.string().max(100).optional(),
})

export async function GET(req: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: '인증 필요', code: 'UNAUTHENTICATED' }, { status: 401 })
  }
  const userId = session.user.id

  const url = new URL(req.url)
  const parsed = QuerySchema.safeParse(Object.fromEntries(url.searchParams))
  if (!parsed.success) {
    return NextResponse.json({ error: '잘못된 요청', code: 'VALIDATION_ERROR' }, { status: 400 })
  }
  const { cursor, limit, q } = parsed.data

  try {
    const wikis = await prisma.wiki.findMany({
      where: {
        userId,
        ...(q && {
          concept: { canonicalName: { contains: q, mode: 'insensitive' } },
        }),
        ...(cursor && { id: { lt: cursor } }),
      },
      include: { concept: { select: { canonicalName: true } } },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    })

    const hasMore = wikis.length > limit
    const page = hasMore ? wikis.slice(0, limit) : wikis
    const nextCursor = hasMore ? page[page.length - 1].id : null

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
