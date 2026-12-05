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

  // 신규 Concept 생성
  const created = await tx.concept.create({
    data: { userId, canonicalName, description },
  })
  return created.id
}
