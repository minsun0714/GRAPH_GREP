import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import type { ConceptDetail } from '@/types/api'

type Params = { params: Promise<{ id: string }> }

function isPrismaUniqueError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code: string }).code === 'P2002'
  )
}

async function buildConceptDetail(
  conceptId: string,
  userId: string
): Promise<ConceptDetail | null> {
  const concept = await prisma.concept.findFirst({
    where: { id: conceptId, userId },
    include: {
      sessionConcepts: {
        include: { session: { select: { id: true, title: true } } },
      },
    },
  })
  if (!concept) return null

  return {
    id: concept.id,
    name: concept.canonicalName,
    description: concept.description,
    sources: concept.sessionConcepts.map((sc) => ({
      sessionId: sc.session.id,
      sessionTitle: sc.session.title,
      messageId: null,
    })),
    wikiTarget: null,
  }
}

export async function GET(req: Request, { params }: Params) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: '인증 필요', code: 'UNAUTHENTICATED' }, { status: 401 })
  }
  const userId = session.user.id
  const { id: conceptId } = await params

  // sessionId query param: 소유권 검증용 (04단계 wikiTarget 미구현)
  const url = new URL(req.url)
  const sessionId = url.searchParams.get('sessionId')
  if (sessionId) {
    const ls = await prisma.learningSession.findFirst({ where: { id: sessionId, userId } })
    if (!ls) {
      return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
    }
  }

  const detail = await buildConceptDetail(conceptId, userId)
  if (!detail) {
    return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
  }

  return NextResponse.json({ data: detail }, { headers: { 'Cache-Control': 'no-store' } })
}

const PatchSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().max(2000).optional(),
})

export async function PATCH(req: Request, { params }: Params) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: '인증 필요', code: 'UNAUTHENTICATED' }, { status: 401 })
  }
  const userId = session.user.id
  const { id: conceptId } = await params

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: '잘못된 요청', code: 'VALIDATION_ERROR' }, { status: 400 })
  }

  const parsed = PatchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: '잘못된 요청', code: 'VALIDATION_ERROR' }, { status: 400 })
  }

  if (!parsed.data.name && parsed.data.description === undefined) {
    return NextResponse.json(
      { error: '수정할 필드가 없습니다', code: 'VALIDATION_ERROR' },
      { status: 400 }
    )
  }

  const existing = await prisma.concept.findFirst({ where: { id: conceptId, userId } })
  if (!existing) {
    return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
  }

  try {
    await prisma.concept.update({
      where: { id: conceptId },
      data: {
        ...(parsed.data.name !== undefined && { canonicalName: parsed.data.name }),
        ...(parsed.data.description !== undefined && { description: parsed.data.description }),
      },
    })
  } catch (err) {
    if (isPrismaUniqueError(err)) {
      return NextResponse.json(
        { error: '같은 이름의 개념이 이미 있습니다', code: 'CONCEPT_NAME_CONFLICT' },
        { status: 409 }
      )
    }
    console.error('[PATCH /api/concepts/:id]', err)
    return NextResponse.json({ error: '서버 오류', code: 'INTERNAL_ERROR' }, { status: 500 })
  }

  const detail = await buildConceptDetail(conceptId, userId)
  if (!detail) {
    return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
  }

  return NextResponse.json({ data: detail }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function DELETE(_req: Request, { params }: Params) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: '인증 필요', code: 'UNAUTHENTICATED' }, { status: 401 })
  }
  const userId = session.user.id
  const { id: conceptId } = await params

  const existing = await prisma.concept.findFirst({ where: { id: conceptId, userId } })
  if (!existing) {
    return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
  }

  // 전역 삭제: ConceptRelation, SessionConcept, ConceptAlias는 Prisma onDelete: Cascade로 처리
  try {
    await prisma.concept.delete({ where: { id: conceptId } })
  } catch (err) {
    console.error('[DELETE /api/concepts/:id]', err)
    return NextResponse.json({ error: '서버 오류', code: 'INTERNAL_ERROR' }, { status: 500 })
  }

  return new Response(null, { status: 204 })
}
