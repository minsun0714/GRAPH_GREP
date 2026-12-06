import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import type { WikiTarget } from '@/types/api'

type WikiTargetInput = {
  userId: string
  conceptId: string
  sessionId?: string | null
  sectionKey?: string | null
}

/**
 * API_SPEC §10 target 선택 규칙:
 * 1. sectionKey 명시 + 해당 위키에 존재 → explicit-section
 * 2. sessionId 기준 WikiSectionSource 중 message.createdAt DESC → session-source
 * 3. 동률: section.order ASC, stableKey ASC
 * 4. 연결 없거나 sessionId 생략 → 첫 섹션 (order ASC) → first-section
 * 5. 섹션 없음 → sectionKey=null, reason=empty-document
 * 존재하지 않는 sectionKey는 fallback(2→4)으로 처리.
 */
export async function computeWikiTarget(input: WikiTargetInput): Promise<WikiTarget | null> {
  const { userId, conceptId, sessionId, sectionKey } = input

  const wiki = await prisma.wiki.findFirst({
    where: { conceptId, userId },
    select: { id: true },
  })
  if (!wiki) return null

  // 1. 명시적 sectionKey 존재 확인
  if (sectionKey) {
    const section = await prisma.wikiSection.findFirst({
      where: { wikiId: wiki.id, stableKey: sectionKey, wiki: { userId } },
      select: { stableKey: true },
    })
    if (section) {
      return {
        conceptId,
        wikiId: wiki.id,
        sectionKey: section.stableKey,
        reason: 'explicit-section',
      }
    }
    // 존재하지 않는 sectionKey → fallback 진행 (404 아님)
  }

  // 2. sessionId 기반 출처 섹션 선택
  if (sessionId) {
    const ls = await prisma.learningSession.findFirst({
      where: { id: sessionId, userId },
      select: { id: true },
    })
    if (ls) {
      const sourceRow = await prisma.wikiSectionSource.findFirst({
        where: {
          sessionId,
          wikiSection: { wikiId: wiki.id, wiki: { userId } },
        },
        include: {
          wikiSection: { select: { stableKey: true, order: true } },
          message: { select: { createdAt: true } },
        },
        orderBy: [
          { message: { createdAt: 'desc' } },
          { wikiSection: { order: 'asc' } },
          { wikiSection: { stableKey: 'asc' } },
        ],
      })
      if (sourceRow) {
        return {
          conceptId,
          wikiId: wiki.id,
          sectionKey: sourceRow.wikiSection.stableKey,
          reason: 'session-source',
        }
      }
    }
  }

  // 3. 첫 섹션 fallback
  const firstSection = await prisma.wikiSection.findFirst({
    where: { wikiId: wiki.id, wiki: { userId } },
    orderBy: [{ order: 'asc' }, { stableKey: 'asc' }],
    select: { stableKey: true },
  })

  if (firstSection) {
    return {
      conceptId,
      wikiId: wiki.id,
      sectionKey: firstSection.stableKey,
      reason: 'first-section',
    }
  }

  // 4. 섹션 없음
  return {
    conceptId,
    wikiId: wiki.id,
    sectionKey: null,
    reason: 'empty-document',
  }
}

/** 그래프 노드용 wikiTarget 배치 조회 */
export async function computeWikiTargetForNodes(
  userId: string,
  conceptIds: string[],
  sessionId?: string,
  db: Prisma.TransactionClient = prisma
): Promise<Map<string, WikiTarget>> {
  if (conceptIds.length === 0) return new Map()

  // 위키가 있는 개념 조회
  const wikis = await db.wiki.findMany({
    where: { userId, conceptId: { in: conceptIds } },
    select: { id: true, conceptId: true },
  })
  if (wikis.length === 0) return new Map()

  const wikiMap = new Map(wikis.map((w) => [w.conceptId, w.id]))
  const wikiIds = wikis.map((w) => w.id)

  // sessionId 기반 최신 출처 섹션 (각 wikiId별 1개)
  const sourceSections = sessionId
    ? await db.wikiSectionSource.findMany({
        where: {
          sessionId,
          session: { userId },
          wikiSection: { wikiId: { in: wikiIds }, wiki: { userId } },
        },
        include: {
          wikiSection: { select: { wikiId: true, stableKey: true, order: true } },
          message: { select: { createdAt: true } },
        },
        orderBy: [
          { message: { createdAt: 'desc' } },
          { wikiSection: { order: 'asc' } },
          { wikiSection: { stableKey: 'asc' } },
        ],
      })
    : []

  // wikiId → best section 맵 (첫 번째가 best — orderBy 적용됨)
  const sessionSourceMap = new Map<string, string>()
  for (const row of sourceSections) {
    const wikiId = row.wikiSection.wikiId
    if (!sessionSourceMap.has(wikiId)) {
      sessionSourceMap.set(wikiId, row.wikiSection.stableKey)
    }
  }

  // session-source 없는 위키는 첫 섹션 fallback
  const noSessionWikiIds = wikiIds.filter((id) => !sessionSourceMap.has(id))
  const firstSections =
    noSessionWikiIds.length > 0
      ? await db.wikiSection.findMany({
          where: { wikiId: { in: noSessionWikiIds }, wiki: { userId } },
          select: { wikiId: true, stableKey: true, order: true },
          orderBy: [{ order: 'asc' }, { stableKey: 'asc' }],
          distinct: ['wikiId'],
        })
      : []

  const firstSectionMap = new Map(firstSections.map((s) => [s.wikiId, s.stableKey]))

  const result = new Map<string, WikiTarget>()
  for (const [conceptId, wikiId] of wikiMap) {
    const sessionKey = sessionSourceMap.get(wikiId)
    if (sessionKey) {
      result.set(conceptId, {
        conceptId,
        wikiId,
        sectionKey: sessionKey,
        reason: 'session-source',
      })
      continue
    }
    const firstKey = firstSectionMap.get(wikiId)
    if (firstKey) {
      result.set(conceptId, {
        conceptId,
        wikiId,
        sectionKey: firstKey,
        reason: 'first-section',
      })
      continue
    }
    result.set(conceptId, {
      conceptId,
      wikiId,
      sectionKey: null,
      reason: 'empty-document',
    })
  }
  return result
}
