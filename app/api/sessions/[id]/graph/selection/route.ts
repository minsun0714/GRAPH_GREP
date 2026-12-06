import { scheduleTags } from '@/lib/tags/classify'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { waitUntil } from '@vercel/functions'
import { runWikiJob } from '@/lib/wiki/generate'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'

const selectionSchema = z.object({ conceptIds: z.array(z.string().min(1)).max(1000) })

/** Additive and naturally idempotent: selected nodes plus current-session relations between saved nodes. */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: '인증 필요' }, { status: 401 })
  if (req.headers.get('origin') !== new URL(req.url).origin)
    return NextResponse.json({ error: '잘못된 요청' }, { status: 403 })
  const parsed = selectionSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success)
    return NextResponse.json({ error: '추가할 개념을 선택해 주세요.' }, { status: 400 })
  const userId = session.user.id
  const { id: sessionId } = await params
  const ids = [...new Set(parsed.data.conceptIds)]
  try {
    const saved = await prisma.$transaction(async (tx) => {
      const owned = await tx.learningSession.findFirst({ where: { id: sessionId, userId } })
      if (!owned) return null
      const members = await tx.sessionConcept.findMany({
        where: { sessionId, conceptId: { in: ids }, concept: { userId } },
        select: { conceptId: true },
      })
      if (members.length !== ids.length) return null
      const missingWiki = await tx.concept.findMany({
        where: { userId, id: { in: ids }, wiki: { is: null } },
        select: { id: true },
      })
      // Stable per-concept key makes retries/concurrent requests safe. AI runs only after commit.
      await tx.wikiJob.createMany({
        data: missingWiki.map(({ id }) => ({
          userId,
          conceptId: id,
          sessionId,
          idempotencyKey: `knowledge:${id}`,
        })),
        skipDuplicates: true,
      })
      const jobs = await tx.wikiJob.findMany({
        where: { userId, conceptId: { in: ids }, status: { in: ['pending', 'running'] } },
        select: {
          id: true,
          conceptId: true,
          sessionId: true,
          status: true,
          result: true,
          wikiId: true,
          errorCode: true,
        },
      })
      const now = new Date()
      await tx.concept.updateMany({
        where: { userId, id: { in: ids }, savedAt: null },
        data: { savedAt: now },
      })
      await tx.conceptRelation.updateMany({
        where: {
          userId,
          sessionId,
          sourceConcept: { userId, savedAt: { not: null } },
          targetConcept: { userId, savedAt: { not: null } },
          savedAt: null,
        },
        data: { savedAt: now },
      })
      return { conceptIds: ids, jobs }
    })
    if (!saved)
      return NextResponse.json({ error: '대화 또는 개념을 찾을 수 없어요.' }, { status: 404 })
    await scheduleTags(userId, saved.conceptIds)
    // Parallel jobs are independently claimed; a failure never removes committed knowledge.
    waitUntil(
      Promise.all(
        saved.jobs.filter((job) => job.status === 'pending').map((job) => runWikiJob(job.id))
      )
    )
    return NextResponse.json({ data: saved }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('[graph selection]', error)
    return NextResponse.json({ error: '추가하지 못했어요. 다시 시도해 주세요.' }, { status: 500 })
  }
}

export const maxDuration = 300
