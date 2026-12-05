import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import type { Session } from '@/types/api'
import type { LearningSession, Generation } from '@prisma/client'

function sessionToDto(s: LearningSession, lastGen?: Pick<Generation, 'id'> | null): Session {
  return {
    id: s.id,
    title: s.title,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
    activeGenerationId: s.activeGenerationId,
    lastGenerationId: lastGen?.id ?? null,
  }
}

const PatchSchema = z.object({
  title: z.string().min(1).max(100),
})

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: '인증 필요', code: 'UNAUTHENTICATED' }, { status: 401 })
  }
  const { id } = await params

  try {
    const ls = await prisma.learningSession.findFirst({ where: { id, userId: session.user.id } })
    if (!ls) {
      return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
    }
    return NextResponse.json(
      { data: sessionToDto(ls) },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err) {
    console.error('[GET /api/sessions/:id] DB error:', err)
    return NextResponse.json({ error: '서버 오류', code: 'INTERNAL_ERROR' }, { status: 500 })
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: '인증 필요', code: 'UNAUTHENTICATED' }, { status: 401 })
  }
  const { id } = await params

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

  try {
    const existing = await prisma.learningSession.findFirst({
      where: { id, userId: session.user.id },
    })
    if (!existing) {
      return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
    }

    const updated = await prisma.learningSession.update({
      where: { id },
      data: { title: parsed.data.title, titleUserEdited: true },
    })

    return NextResponse.json(
      { data: sessionToDto(updated) },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err) {
    console.error('[PATCH /api/sessions/:id] DB error:', err)
    return NextResponse.json({ error: '서버 오류', code: 'INTERNAL_ERROR' }, { status: 500 })
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: '인증 필요', code: 'UNAUTHENTICATED' }, { status: 401 })
  }
  const { id } = await params

  try {
    const existing = await prisma.learningSession.findFirst({
      where: { id, userId: session.user.id },
      select: { id: true, activeGenerationId: true },
    })
    if (!existing) {
      return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
    }

    // 진행 중 generation이 있으면 먼저 cancelled 처리
    if (existing.activeGenerationId) {
      await prisma.generation.updateMany({
        where: { id: existing.activeGenerationId, status: { in: ['queued', 'streaming'] } },
        data: { status: 'cancelled' },
      })
    }

    // 세션 삭제 (Message, Generation cascade)
    await prisma.learningSession.delete({ where: { id } })

    return new Response(null, { status: 204 })
  } catch (err) {
    console.error('[DELETE /api/sessions/:id] DB error:', err)
    return NextResponse.json({ error: '서버 오류', code: 'INTERNAL_ERROR' }, { status: 500 })
  }
}
