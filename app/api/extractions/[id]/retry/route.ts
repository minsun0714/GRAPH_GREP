import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { getIdempotencyKey } from '@/lib/idempotency'
import { runExtraction } from '@/lib/graph/extract'
import type { Extraction } from '@/types/api'

type Params = { params: Promise<{ id: string }> }

export async function POST(req: Request, { params }: Params) {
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

  const { id: extractionId } = await params

  const extraction = await prisma.extraction.findFirst({ where: { id: extractionId, userId } })
  if (!extraction) {
    return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
  }

  if (extraction.status !== 'failed') {
    return NextResponse.json(
      { error: 'failed 상태인 추출만 재시도할 수 있습니다', code: 'INVALID_EXTRACTION_STATE' },
      { status: 409 }
    )
  }

  // failed → pending 원자적 전환
  const reset = await prisma.$transaction([
    prisma.extraction.update({
      where: { id: extractionId },
      data: { status: 'pending', errorCode: null },
    }),
    prisma.message.update({
      where: { id: extraction.assistantMessageId },
      data: { extractionStatus: 'pending' },
    }),
  ])

  const updated = reset[0]

  // 비동기 재실행
  runExtraction(extractionId).catch((err) =>
    console.error('[POST /api/extractions/:id/retry] runExtraction error:', err)
  )

  const dto: Extraction = {
    id: updated.id,
    sessionId: updated.sessionId,
    assistantMessageId: updated.assistantMessageId,
    status: updated.status as Extraction['status'],
    errorCode: updated.errorCode,
  }

  return NextResponse.json({ data: dto }, { status: 202, headers: { 'Cache-Control': 'no-store' } })
}
