import type { Prisma } from '@prisma/client'
import { normalizeCanonicalName } from './normalize'

type Tx = Prisma.TransactionClient

export async function findOrCreateConcept(params: {
  userId: string
  canonicalName: string
  description: string
  isSameAs?: string | null
  tx: Tx
}): Promise<string> {
  const { userId, canonicalName, description, isSameAs, tx } = params

  // AI가 isSameAs(기존 개념 ID)를 제안한 경우 먼저 확인
  if (isSameAs) {
    const existing = await tx.concept.findFirst({
      where: { id: isSameAs, userId },
    })
    if (existing) {
      if (!existing.description && description) {
        await tx.concept.update({
          where: { id: existing.id },
          data: { description },
        })
      }
      return existing.id
    }
  }

  // canonicalName 대소문자 무시 exact match
  const normalized = normalizeCanonicalName(canonicalName)
  const existing = await tx.concept.findFirst({
    where: {
      userId,
      canonicalName: { equals: normalized, mode: 'insensitive' },
    },
  })

  if (existing) {
    if (!existing.description && description) {
      await tx.concept.update({
        where: { id: existing.id },
        data: { description },
      })
    }
    return existing.id
  }

  // Previously stored alias (e.g. 'React.js' → React).
  // Collect all case-insensitive matches, then count distinct conceptIds.
  // Multiple alias rows for the same concept (different cases) still resolve to one concept.
  // If two or more distinct concepts share the alias the match is ambiguous — skip to create.
  const aliasMatches = await tx.conceptAlias.findMany({
    where: { alias: { equals: canonicalName, mode: 'insensitive' }, concept: { userId } },
    select: { concept: { select: { id: true, description: true } } },
  })
  const byConceptId = new Map<string, { id: string; description: string }>()
  for (const m of aliasMatches) byConceptId.set(m.concept.id, m.concept)
  if (byConceptId.size === 1) {
    const matched = [...byConceptId.values()][0]
    if (!matched.description && description) {
      await tx.concept.update({ where: { id: matched.id }, data: { description } })
    }
    return matched.id
  }
  // 0 matches → create new; 2+ matches → ambiguous, create new

  // 신규 Concept 생성
  const created = await tx.concept.create({
    data: { userId, canonicalName, description },
  })
  return created.id
}
