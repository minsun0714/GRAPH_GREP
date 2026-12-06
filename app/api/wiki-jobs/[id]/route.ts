import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { recoverStaleWikiJobs } from '@/lib/wiki/generate'
import type { WikiJob } from '@/types/api'

type Params = { params: Promise<{ id: string }> }

function toWikiJobDto(job: {
  id: string
  conceptId: string
  sessionId: string | null
  status: string
  result: string | null
  wikiId: string | null
  errorCode: string | null
}): WikiJob {
  return {
    id: job.id,
    conceptId: job.conceptId,
    sessionId: job.sessionId ?? '',
    status: job.status as WikiJob['status'],
    result: job.result as WikiJob['result'],
    wikiId: job.wikiId,
    errorCode: job.errorCode,
  }
}

export async function GET(_req: Request, { params }: Params) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: '인증 필요', code: 'UNAUTHENTICATED' }, { status: 401 })
  }
  const userId = session.user.id
  const { id } = await params

  // stale 복구 선행 (pending > 15분, running > 5분 → failed)
  await recoverStaleWikiJobs(userId)

  const job = await prisma.wikiJob.findFirst({
    where: { id, userId },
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
  if (!job) {
    return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
  }

  return NextResponse.json(
    { data: toWikiJobDto(job) },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
