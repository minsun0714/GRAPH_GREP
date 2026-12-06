import { z } from 'zod'
import type { Prisma } from '@prisma/client'

// Known synonym groups for Korean tech tag terms.
// Each group lists all equivalent forms; the first entry is the preferred canonical form.
const TAG_SYNONYM_GROUPS: string[][] = [
  ['프론트엔드', '프런트엔드', '프론트 엔드', '프런트 엔드'],
  ['백엔드', '백 엔드'],
  ['데이터베이스', '데이타베이스'],
]

const tagCanonical = new Map<string, string>()
for (const group of TAG_SYNONYM_GROUPS) {
  const canonical = group[0]
  for (const variant of group) tagCanonical.set(variant, canonical)
}

// Returns the canonical form and all known synonyms for a given normalizedName.
export function resolveTagSynonyms(normalizedName: string): string[] {
  const canonical = tagCanonical.get(normalizedName) ?? normalizedName
  const group = TAG_SYNONYM_GROUPS.find((g) => g[0] === canonical) ?? [canonical]
  return [...new Set([canonical, ...group])]
}

export const topicSchema = z.object({
  id: z.string(),
  name: z.string(),
  count: z.number().optional(),
})
export type Topic = z.infer<typeof topicSchema>
export const topicFilter = z
  .string()
  .max(200)
  .regex(/^[A-Za-z0-9_-]*$/)
  .default('')
export const topicWhere = (tag = ''): Prisma.ConceptWhereInput =>
  tag ? { tags: { some: { tagId: tag } } } : {}
export const normalizeName = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ')
export function unclassified(userId: string): Prisma.ConceptWhereInput {
  return { userId, savedAt: { not: null }, tags: { none: {} }, tagAttempts: { lt: 3 } }
}
export function eligible(userId: string): Prisma.ConceptWhereInput {
  return {
    ...unclassified(userId),
    OR: [
      { tagStatus: { in: ['none', 'completed'] } },
      { tagStatus: 'failed', tagUpdatedAt: { lt: new Date(Date.now() - 60_000) } },
    ],
  }
}
