import { scheduleTags } from '@/lib/tags/classify'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { waitUntil } from '@vercel/functions'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import {
  checkIdempotency,
  hashBody,
  storeIdempotencyResult,
  getIdempotencyKey,
} from '@/lib/idempotency'
import { runWikiJob, recoverStaleWikiJobs } from '@/lib/wiki/generate'
import type { WikiJob } from '@/types/api'

type Params = { params: Promise<{ conceptId: string }> }

const BodySchema = z.object({
  sessionId: z.string().min(1),
})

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

export async function POST(req: Request, { params }: Params) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: '인증 필요', code: 'UNAUTHENTICATED' }, { status: 401 })
  }
  const userId = session.user.id
  const { conceptId } = await params

  const idemKey = getIdempotencyKey(req)
  if (!idemKey) {
    return NextResponse.json(
      { error: 'Idempotency-Key 헤더가 필요합니다', code: 'MISSING_IDEMPOTENCY_KEY' },
      { status: 400 }
    )
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: '잘못된 요청', code: 'VALIDATION_ERROR' }, { status: 400 })
  }

  const parsed = BodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: '잘못된 요청', code: 'VALIDATION_ERROR' }, { status: 400 })
  }
  const { sessionId } = parsed.data

  const path = `/api/wiki/${conceptId}/generations`
  const bodyHash = hashBody({ sessionId })

  // 멱등성 확인
  const idemResult = await checkIdempotency({
    userId,
    method: 'POST',
    path,
    key: idemKey,
    bodyHash,
  })
  if (idemResult.status === 'conflict') {
    return NextResponse.json(
      { error: '같은 키로 다른 요청이 이미 처리됐습니다', code: 'IDEMPOTENCY_CONFLICT' },
      { status: 409 }
    )
  }
  if (idemResult.status === 'replay') {
    const ref = idemResult.resourceRef as { jobId: string }
    const job = await prisma.wikiJob.findUnique({ where: { id: ref.jobId } })
    if (job) {
      return NextResponse.json({ data: toWikiJobDto(job) }, { status: 202 })
    }
  }

  // 소유권 검증
  const [concept, ls] = await Promise.all([
    prisma.concept.findFirst({ where: { id: conceptId, userId }, select: { id: true } }),
    prisma.learningSession.findFirst({ where: { id: sessionId, userId }, select: { id: true } }),
  ])
  if (!concept) {
    return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
  }
  if (!ls) {
    return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
  }

  // 세션에 완료된 메시지 존재 여부 확인
  const hasMessages = await prisma.message.findFirst({
    where: { sessionId, role: 'assistant' },
    select: { id: true },
  })
  if (!hasMessages) {
    return NextResponse.json(
      { error: '완료된 대화가 없습니다', code: 'NO_SOURCE_MESSAGES' },
      { status: 422 }
    )
  }

  // stale 복구 선행 (pending > 15분, running > 5분 → failed 로 전환해 partial index 해제)
  await recoverStaleWikiJobs(userId)

  // 작업 생성 — partial unique index(wiki_job_one_active)가 동시 활성 작업을 DB 레벨에서 차단
  const jobSelect = {
    id: true,
    conceptId: true,
    sessionId: true,
    status: true,
    result: true,
    wikiId: true,
    errorCode: true,
  } as const

  let newJob: {
    id: string
    conceptId: string
    sessionId: string | null
    status: string
    result: string | null
    wikiId: string | null
    errorCode: string | null
  }

  try {
    newJob = await prisma.$transaction(async (tx) => {
      // Any creation entry point adopts the same knowledge lifecycle.
      await tx.concept.updateMany({
        where: { id: conceptId, userId, savedAt: null },
        data: { savedAt: new Date() },
      })
      await tx.conceptRelation.updateMany({
        where: {
          userId,
          sessionId,
          savedAt: null,
          sourceConcept: { savedAt: { not: null } },
          targetConcept: { savedAt: { not: null } },
        },
        data: { savedAt: new Date() },
      })
      return tx.wikiJob.create({
        data: { userId, conceptId, sessionId, idempotencyKey: idemKey },
        select: jobSelect,
      })
    })
  } catch (err) {
    // P2002: partial unique index 위반 → 활성 작업 존재
    if ((err as { code?: string })?.code === 'P2002') {
      const activeJob = await prisma.wikiJob.findFirst({
        where: { userId, conceptId, status: { in: ['pending', 'running'] } },
        select: { id: true },
      })
      return NextResponse.json(
        {
          error: '이 개념에 활성 작업이 있습니다',
          code: 'GENERATION_IN_PROGRESS',
          details: { jobId: activeJob?.id ?? null },
        },
        { status: 409 }
      )
    }
    console.error('[POST /api/wiki/:conceptId/generations]', err)
    return NextResponse.json({ error: '서버 오류', code: 'INTERNAL_ERROR' }, { status: 500 })
  }

  // 멱등성 결과 저장
  await storeIdempotencyResult({
    userId,
    method: 'POST',
    path,
    key: idemKey,
    bodyHash,
    resourceRef: { jobId: newJob.id },
  })

  // waitUntil: 응답 후 Vercel 함수 수명 내에서 실행 보장
  waitUntil(runWikiJob(newJob.id))
  await scheduleTags(userId, [conceptId])

  return NextResponse.json({ data: toWikiJobDto(newJob) }, { status: 202 })
}

export const maxDuration = 300
