import { z } from 'zod'
import type { Prisma } from '@prisma/client'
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
