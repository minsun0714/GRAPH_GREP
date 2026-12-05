import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import type { Generation } from '@/types/api'

function generationToDto(g: {
  id: string
  sessionId: string
  userMessageId: string
  assistantMessageId: string | null
  status: string
  errorCode: string | null
  createdAt: Date
  updatedAt: Date
}): Generation {
  return {
    id: g.id,
    sessionId: g.sessionId,
    userMessageId: g.userMessageId,
    assistantMessageId: g.assistantMessageId,
    status: g.status as Generation['status'],
    errorCode: g.errorCode,
    createdAt: g.createdAt.toISOString(),
    updatedAt: g.updatedAt.toISOString(),
  }
}

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: '인증 필요', code: 'UNAUTHENTICATED' }, { status: 401 })
  }
  const userId = session.user.id
  const { id } = await params

  try {
    const result = await prisma.$transaction(async (tx) => {
      const gen = await tx.generation.findFirst({ where: { id, userId } })
      if (!gen) return { notFound: true as const }

      // 이미 종결 상태이면 현재 상태 그대로 반환
      if (['completed', 'failed', 'cancelled'].includes(gen.status)) {
        return { gen }
      }

      // 원자적 취소
      const cancelled = await tx.generation.update({
        where: { id },
        data: { status: 'cancelled' },
      })

      await tx.learningSession.updateMany({
        where: { id: gen.sessionId, activeGenerationId: id },
        data: { activeGenerationId: null },
      })

      return { gen: cancelled }
    })

    if ('notFound' in result) {
      return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
    }

    return NextResponse.json(
      { data: generationToDto(result.gen) },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err) {
    console.error('[POST /api/generations/:id/cancel] DB error:', err)
    return NextResponse.json({ error: '서버 오류', code: 'INTERNAL_ERROR' }, { status: 500 })
  }
}
