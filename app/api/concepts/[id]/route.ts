import { NextResponse } from 'next/server'
import { unstable_rethrow } from 'next/navigation'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { computeWikiTarget } from '@/lib/wiki/target'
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
  userId: string,
  sessionId?: string | null
): Promise<ConceptDetail | null> {
  const concept = await prisma.concept.findFirst({
    where: { id: conceptId, userId },
    include: {
      sessionConcepts: {
        where: { session: { userId } },
        include: { session: { select: { id: true, title: true } } },
      },
    },
  })
  if (!concept) return null

  const wikiTarget = await computeWikiTarget({ userId, conceptId, sessionId })

  return {
    id: concept.id,
    name: concept.canonicalName,
    description: concept.description,
    sources: concept.sessionConcepts.map((sc) => ({
      sessionId: sc.session.id,
      sessionTitle: sc.session.title,
      messageId: null,
    })),
    wikiTarget,
  }
}

const conceptRequestSchema = z.object({
  id: z.string().min(1).max(200),
  sessionId: z.string().min(1).max(200).optional(),
})
const READ_HEADERS = { 'Cache-Control': 'no-store' }

export async function GET(req: Request, { params }: Params) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: '인증 필요', code: 'UNAUTHENTICATED' },
        { status: 401, headers: READ_HEADERS }
      )
    }
    const parsed = conceptRequestSchema.safeParse({
      id: (await params).id,
      sessionId: new URL(req.url).searchParams.get('sessionId') ?? undefined,
    })
    if (!parsed.success)
      return NextResponse.json(
        { error: '잘못된 요청', code: 'VALIDATION_ERROR' },
        { status: 400, headers: READ_HEADERS }
      )
    const userId = session.user.id
    if (parsed.data.sessionId) {
      const source = await prisma.learningSession.findFirst({
        where: { id: parsed.data.sessionId, userId },
      })
      if (!source)
        return NextResponse.json(
          { error: '없음', code: 'NOT_FOUND' },
          { status: 404, headers: READ_HEADERS }
        )
    }
    const detail = await buildConceptDetail(parsed.data.id, userId, parsed.data.sessionId)
    if (!detail)
      return NextResponse.json(
        { error: '없음', code: 'NOT_FOUND' },
        { status: 404, headers: READ_HEADERS }
      )
    return NextResponse.json({ data: detail }, { headers: READ_HEADERS })
  } catch (error) {
    unstable_rethrow(error)
    console.error('[GET /api/concepts/:id]', error)
    return NextResponse.json(
      { error: '개념을 불러오지 못했어요.', code: 'INTERNAL_ERROR' },
      { status: 500, headers: READ_HEADERS }
    )
  }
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

  const detail = await buildConceptDetail(conceptId, userId, null)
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
