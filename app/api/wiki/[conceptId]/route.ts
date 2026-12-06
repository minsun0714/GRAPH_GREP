import { createHash } from 'crypto'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { computeWikiTarget } from '@/lib/wiki/target'
import type { Wiki, WikiSectionDto, Source } from '@/types/api'

type Params = { params: Promise<{ conceptId: string }> }

function computeRevision(sectionSigs: string[], sourceSessionIds: string[]): string {
  const content = [...sectionSigs.sort(), '|', ...sourceSessionIds.sort()].join(',')
  return createHash('sha256').update(content).digest('hex').slice(0, 16)
}

async function buildWiki(
  wikiId: string,
  userId: string,
  conceptId: string,
  sessionId: string | null,
  sectionKey: string | null
): Promise<Wiki | null> {
  const wiki = await prisma.wiki.findFirst({
    where: { id: wikiId, userId },
    include: {
      concept: {
        select: {
          canonicalName: true,
          tags: {
            where: { tag: { userId } },
            select: { tag: { select: { id: true, name: true } } },
            orderBy: { tag: { name: 'asc' } },
          },
        },
      },
      sections: {
        orderBy: { order: 'asc' },
        include: {
          sources: {
            where: { sessionId: { not: null } },
            include: { session: { select: { id: true, title: true } } },
          },
        },
      },
      sources: {
        where: { sessionId: { not: null } },
        include: { session: { select: { id: true, title: true } } },
      },
    },
  })
  if (!wiki) return null

  const sections: WikiSectionDto[] = wiki.sections.map((s) => ({
    id: s.id,
    stableKey: s.stableKey,
    heading: s.heading,
    content: s.content,
    order: s.order,
    sources: s.sources
      .filter((src) => src.session)
      .map((src) => ({
        sessionId: src.session!.id,
        sessionTitle: src.session!.title,
        messageId: src.messageId,
      })) satisfies Source[],
  }))

  const sources: Source[] = wiki.sources
    .filter((src) => src.session)
    .map((src) => ({
      sessionId: src.session!.id,
      sessionTitle: src.session!.title,
      messageId: null,
    }))

  const target = await computeWikiTarget({ userId, conceptId, sessionId, sectionKey })
  // wiki 존재하므로 target은 항상 non-null
  const resolvedTarget = target ?? {
    conceptId,
    wikiId,
    sectionKey: null,
    reason: 'empty-document' as const,
  }

  const revision = computeRevision(
    wiki.sections.map((s) => `${s.stableKey}:${s.heading}:${s.content}:${s.order}`),
    wiki.sources.filter((s) => s.sessionId).map((s) => s.sessionId!)
  )

  return {
    id: wiki.id,
    conceptId,
    title: wiki.concept.canonicalName,
    tags: wiki.concept.tags.map(({ tag }) => tag),
    updatedAt: wiki.updatedAt.toISOString(),
    revision,
    sections,
    sources,
    target: resolvedTarget,
    sourceState: sources.length > 0 ? 'available' : 'none',
  }
}

export async function GET(req: Request, { params }: Params) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: '인증 필요', code: 'UNAUTHENTICATED' }, { status: 401 })
  }
  const userId = session.user.id
  const { conceptId } = await params

  const url = new URL(req.url)
  const sessionId = url.searchParams.get('sessionId')
  const sectionKey = url.searchParams.get('sectionKey')

  // sessionId 소유권 검증
  if (sessionId) {
    const ls = await prisma.learningSession.findFirst({ where: { id: sessionId, userId } })
    if (!ls) {
      return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
    }
  }

  const wiki = await prisma.wiki.findFirst({
    where: { conceptId, userId },
    select: { id: true },
  })
  if (!wiki) {
    return NextResponse.json({ error: '위키 없음', code: 'WIKI_NOT_FOUND' }, { status: 404 })
  }

  try {
    const data = await buildWiki(wiki.id, userId, conceptId, sessionId, sectionKey)
    if (!data) {
      return NextResponse.json({ error: '위키 없음', code: 'WIKI_NOT_FOUND' }, { status: 404 })
    }
    return NextResponse.json({ data }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('[GET /api/wiki/:conceptId]', err)
    return NextResponse.json({ error: '서버 오류', code: 'INTERNAL_ERROR' }, { status: 500 })
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: '인증 필요', code: 'UNAUTHENTICATED' }, { status: 401 })
  }
  const userId = session.user.id
  const { conceptId } = await params

  const wiki = await prisma.wiki.findFirst({
    where: { conceptId, userId },
    select: { id: true },
  })
  if (!wiki) {
    return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
  }

  // 활성 작업 존재 시 409
  const activeJob = await prisma.wikiJob.findFirst({
    where: { userId, conceptId, status: { in: ['pending', 'running'] } },
    select: { id: true },
  })
  if (activeJob) {
    return NextResponse.json(
      { error: '진행 중인 작업이 있습니다', code: 'RESOURCE_BUSY' },
      { status: 409 }
    )
  }

  try {
    // Wiki 삭제. Concept·ConceptRelation은 보존 (Prisma onDelete: Cascade가 Wiki 하위만 처리)
    await prisma.wiki.delete({ where: { id: wiki.id } })
    return new Response(null, { status: 204 })
  } catch (err) {
    console.error('[DELETE /api/wiki/:conceptId]', err)
    return NextResponse.json({ error: '서버 오류', code: 'INTERNAL_ERROR' }, { status: 500 })
  }
}
