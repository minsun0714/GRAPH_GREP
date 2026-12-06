import { z } from 'zod'
import { wikiTargetSchema } from '@/hooks/graph/contracts'
import type { ConceptDetail, Wiki, WikiSummary, WikiJob } from '@/types/api'
export type { Wiki, WikiSummary, WikiJob } from '@/types/api'

const sourceSchema = z.object({
  sessionId: z.string(),
  sessionTitle: z.string(),
  messageId: z.string().nullable(),
})
export const wikiSummarySchema = z.object({
  id: z.string(),
  conceptId: z.string(),
  title: z.string(),
  updatedAt: z.string(),
})
export const wikiSchema: z.ZodType<Wiki> = wikiSummarySchema.extend({
  tags: z.array(z.object({ id: z.string(), name: z.string() })).optional(),
  revision: z.string(),
  sections: z.array(
    z.object({
      id: z.string(),
      stableKey: z.string(),
      heading: z.string(),
      content: z.string(),
      order: z.number(),
      sources: z.array(sourceSchema),
    })
  ),
  sources: z.array(sourceSchema),
  target: wikiTargetSchema,
  sourceState: z.enum(['available', 'none']),
})
export const wikiJobSchema: z.ZodType<WikiJob> = z.object({
  id: z.string(),
  conceptId: z.string(),
  sessionId: z.string(),
  status: z.enum(['pending', 'running', 'completed', 'failed']),
  result: z.enum(['created', 'updated', 'unchanged']).nullable(),
  wikiId: z.string().nullable(),
  errorCode: z.string().nullable(),
})
// Wire schemas stay client-owned; shared DTO ownership belongs to the backend.
export type WikiSelection = { conceptId: string; sessionId?: string }
export interface WikiAdapter {
  read(selection: WikiSelection, signal?: AbortSignal): Promise<Wiki>
  concept(selection: WikiSelection, signal?: AbortSignal): Promise<ConceptDetail>
  list(
    q: string,
    cursor?: string,
    signal?: AbortSignal,
    tag?: string
  ): Promise<{ data: WikiSummary[]; page: { nextCursor: string | null } }>
  generate(selection: WikiSelection, key: string): Promise<WikiJob>
  job(id: string, signal?: AbortSignal): Promise<WikiJob>
  remove(conceptId: string): Promise<void>
}
