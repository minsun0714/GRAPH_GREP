import { NextResponse } from 'next/server'
import { waitUntil } from '@vercel/functions'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { registerExtraction } from '@/lib/extraction/adapter'
import { runExtraction, recoverStaleExtractions } from '@/lib/graph/extract'

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: '인증 필요' }, { status: 401 })
  if (req.headers.get('origin') !== new URL(req.url).origin)
    return NextResponse.json({ error: '잘못된 요청' }, { status: 403 })
  const userId = session.user.id
  const { id: sessionId } = await params
  const owned = await prisma.learningSession.findFirst({ where: { id: sessionId, userId } })
  if (!owned) return NextResponse.json({ error: '대화를 찾을 수 없어요.' }, { status: 404 })
  try {
    await recoverStaleExtractions(sessionId, userId)
    // Generation holds the exact pair even after cancellation/retry or equal timestamps.
    const generations = await prisma.generation.findMany({
      where: { sessionId, userId, status: 'completed', assistantMessageId: { not: null } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    })
    if (!generations.length)
      return NextResponse.json(
        { error: '완료된 답변이 있어야 대화를 정리할 수 있어요.' },
        { status: 422 }
      )
    const existing = await prisma.extraction.findMany({ where: { sessionId, userId } })
    const processed = new Set(existing.map((item) => item.assistantMessageId))
    let registeredCount = 0
    for (const generation of generations) {
      if (!generation.assistantMessageId || processed.has(generation.assistantMessageId)) continue
      const id = await registerExtraction({
        userId,
        sessionId,
        userMessageId: generation.userMessageId,
        assistantMessageId: generation.assistantMessageId,
      })
      if (!id) throw new Error('Extraction registration failed')
      registeredCount++
    }
    // Repeated requests may wake pending jobs, but atomic pending→running claims prevent double execution.
    const pending = await prisma.extraction.findMany({
      where: { sessionId, userId, status: 'pending' },
      select: { id: true },
    })
    waitUntil(
      (async () => {
        for (const item of pending) await runExtraction(item.id)
      })()
    )
    return NextResponse.json(
      { data: { registeredCount } },
      { status: 202, headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error) {
    console.error('[manual extraction]', error)
    return NextResponse.json(
      { error: '대화를 정리하지 못했어요. 다시 시도해 주세요.' },
      { status: 500 }
    )
  }
}
