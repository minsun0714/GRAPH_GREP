import { NextResponse } from 'next/server'
import { createHash } from 'crypto'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { recoverStaleExtractions } from '@/lib/graph/extract'
import { computeWikiTargetForNodes } from '@/lib/wiki/target'
import type { Graph, GraphNode, GraphEdge, Extraction } from '@/types/api'

function computeRevision(
  nodeIds: string[],
  edgeKeys: string[],
  extractionSignatures: string[]
): string {
  // 노드/엣지/추출 삭제 포함 모든 변경을 감지하는 content hash
  const content = [
    ...nodeIds.sort(),
    '|',
    ...edgeKeys.sort(),
    '|',
    ...extractionSignatures.sort(),
  ].join(',')
  return createHash('sha256').update(content).digest('hex').slice(0, 16)
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: '인증 필요', code: 'UNAUTHENTICATED' }, { status: 401 })
  }
  const userId = session.user.id
  const { id: sessionId } = await params

  const ls = await prisma.learningSession.findFirst({ where: { id: sessionId, userId } })
  if (!ls) {
    return NextResponse.json({ error: '없음', code: 'NOT_FOUND' }, { status: 404 })
  }

  try {
    // stale 추출 복구: pending/running 오래된 것 → failed (retry 가능하게)
    await recoverStaleExtractions(sessionId, userId)

    // 세션에 연결된 개념 조회
    const sessionConcepts = await prisma.sessionConcept.findMany({
      where: { sessionId },
      include: {
        concept: { select: { id: true, canonicalName: true, description: true } },
      },
    })

    const conceptIds = sessionConcepts.map((sc) => sc.conceptId)

    // 세션 내 관계 조회 (userId + sessionId 양쪽 조건으로 소유권 보장)
    const relations = await prisma.conceptRelation.findMany({
      where: {
        userId,
        sessionId,
        sourceConceptId: { in: conceptIds.length > 0 ? conceptIds : ['__none__'] },
        targetConceptId: { in: conceptIds.length > 0 ? conceptIds : ['__none__'] },
      },
    })

    // 추출 목록
    const extractions = await prisma.extraction.findMany({
      where: { sessionId, userId },
      orderBy: { createdAt: 'asc' },
    })

    // wikiTarget 배치 조회 (한 번의 쿼리로 모든 노드)
    const wikiTargetMap = await computeWikiTargetForNodes(userId, conceptIds, sessionId)

    // 노드 구성
    const nodes: GraphNode[] = sessionConcepts.map((sc) => ({
      id: sc.conceptId,
      name: sc.concept.canonicalName,
      description: sc.concept.description,
      position: sc.x != null && sc.y != null ? { x: sc.x, y: sc.y } : null,
      wikiTarget: wikiTargetMap.get(sc.conceptId) ?? null,
    }))

    // 엣지 구성: (source, target, label, direction, sourceType) 기준 중복 제거
    const edgeMap = new Map<string, GraphEdge>()
    for (const r of relations) {
      const key = `${r.sourceConceptId}:${r.targetConceptId}:${r.label}:${r.direction}:${r.sourceType}`
      if (!edgeMap.has(key)) {
        edgeMap.set(key, {
          id: r.id,
          source: r.sourceConceptId,
          target: r.targetConceptId,
          label: r.label as GraphEdge['label'],
          direction: r.direction as GraphEdge['direction'],
          sourceType: r.sourceType as GraphEdge['sourceType'],
        })
      }
    }

    const extractionDtos: Extraction[] = extractions.map((e) => ({
      id: e.id,
      sessionId: e.sessionId,
      assistantMessageId: e.assistantMessageId,
      status: e.status as Extraction['status'],
      errorCode: e.errorCode,
    }))

    // revision: content hash — 노드 필드·엣지·추출·위키 연결 모두 감지
    const revision = computeRevision(
      nodes.map(
        (n) =>
          `${n.id}:${n.name}:${n.description}:${n.position?.x ?? ''}:${n.position?.y ?? ''}:${n.wikiTarget?.wikiId ?? ''}:${n.wikiTarget?.sectionKey ?? ''}`
      ),
      Array.from(edgeMap.keys()),
      extractionDtos.map((e) => `${e.id}:${e.status}:${e.errorCode ?? ''}`)
    )

    const graph: Graph = {
      revision,
      nodes,
      edges: Array.from(edgeMap.values()),
      extractions: extractionDtos,
    }

    return NextResponse.json({ data: graph }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('[GET /api/sessions/:id/graph]', err)
    return NextResponse.json({ error: '서버 오류', code: 'INTERNAL_ERROR' }, { status: 500 })
  }
}
