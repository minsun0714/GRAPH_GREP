import { NextResponse } from 'next/server'
import { waitUntil } from '@vercel/functions'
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

  const claimed = await prisma.extraction.updateMany({
    where: { id: extractionId, userId, status: 'failed' },
    data: { status: 'pending', errorCode: null },
  })
  if (!claimed.count) return NextResponse.json({ error: '이미 재시도 중이에요.' }, { status: 409 })
  await prisma.message.updateMany({
    where: { id: extraction.assistantMessageId, sessionId: extraction.sessionId },
    data: { extractionStatus: 'pending' },
  })
  const updated = { ...extraction, status: 'pending', errorCode: null }
  waitUntil(runExtraction(extractionId))

  const dto: Extraction = {
    id: updated.id,
    sessionId: updated.sessionId,
    assistantMessageId: updated.assistantMessageId,
    status: updated.status as Extraction['status'],
    errorCode: updated.errorCode,
  }

  return NextResponse.json({ data: dto }, { status: 202, headers: { 'Cache-Control': 'no-store' } })
}
