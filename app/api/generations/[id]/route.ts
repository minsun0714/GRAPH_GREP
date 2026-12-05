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

const STALE_STREAMING_MS = 5 * 60 * 1000

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: '인증 필요', code: 'UNAUTHENTICATED' }, { status: 401 })
  }
  const { id } = await params

  try {
    let gen = await prisma.generation.findFirst({ where: { id, userId: session.user.id } })
    if (!gen) {
      return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
    }

    // 프로세스 크래시 후 영구 streaming 방지: 5분 초과 시 자동 failed
    if (['queued', 'streaming'].includes(gen.status)) {
      const isStale = Date.now() - gen.updatedAt.getTime() > STALE_STREAMING_MS
      if (isStale) {
        await prisma
          .$transaction(async (tx) => {
            await tx.generation.update({
              where: { id },
              data: { status: 'failed', errorCode: 'STALE_STREAMING' },
            })
            const ls = await tx.learningSession.findFirst({ where: { id: gen!.sessionId } })
            if (ls?.activeGenerationId === id) {
              await tx.learningSession.update({
                where: { id: gen!.sessionId },
                data: { activeGenerationId: null },
              })
            }
          })
          .catch(() => {})
        gen = await prisma.generation.findFirst({ where: { id, userId: session.user.id } })
        if (!gen) {
          return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
        }
      }
    }

    return NextResponse.json(
      { data: generationToDto(gen) },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (err) {
    console.error('[GET /api/generations/:id] DB error:', err)
    return NextResponse.json({ error: '서버 오류', code: 'INTERNAL_ERROR' }, { status: 500 })
  }
}
