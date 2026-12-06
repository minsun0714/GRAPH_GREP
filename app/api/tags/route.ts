import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { unclassified, eligible } from '@/lib/tags/model'
import { recoverTags } from '@/lib/tags/classify'

export async function GET() {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: '인증 필요' }, { status: 401 })
  const userId = session.user.id
  try {
    await recoverTags(userId)
    const [tags, pending, remaining, ready] = await Promise.all([
      prisma.tag.findMany({
        where: { userId, concepts: { some: { concept: { userId, savedAt: { not: null } } } } },
        include: { _count: { select: { concepts: true } } },
        orderBy: [{ concepts: { _count: 'desc' } }, { name: 'asc' }, { id: 'asc' }],
      }),
      prisma.concept.count({ where: { userId, tagStatus: { in: ['pending', 'running'] } } }),
      prisma.concept.count({ where: unclassified(userId) }),
      prisma.concept.count({ where: eligible(userId) }),
    ])
    return NextResponse.json(
      {
        data: tags.map((tag) => ({ id: tag.id, name: tag.name, count: tag._count.concepts })),
        pending,
        remaining,
        ready,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error) {
    console.error('[GET tags]', error)
    return NextResponse.json({ error: '태그를 불러오지 못했어요.' }, { status: 500 })
  }
}
