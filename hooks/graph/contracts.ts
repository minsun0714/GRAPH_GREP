import { z } from 'zod'
import type {
  Graph,
  GraphNode,
  GraphEdge,
  Extraction,
  ConceptDetail,
  WikiTarget,
} from '@/types/api'
export type { Graph, GraphNode, GraphEdge, Extraction } from '@/types/api'
export type Concept = ConceptDetail

export const extractionSchema: z.ZodType<Extraction> = z.object({
  id: z.string(),
  sessionId: z.string(),
  assistantMessageId: z.string(),
  status: z.enum(['pending', 'running', 'done', 'failed']),
  errorCode: z.string().nullable(),
})
export const wikiTargetSchema: z.ZodType<WikiTarget> = z.object({
  conceptId: z.string(),
  wikiId: z.string(),
  sectionKey: z.string().nullable(),
  reason: z.enum(['explicit-section', 'session-source', 'first-section', 'empty-document']),
})
export const graphNodeSchema: z.ZodType<GraphNode> = z.object({
  knowledgeStatus: z.enum(['pending', 'running', 'failed', 'ready']).optional(),
  saved: z.boolean().optional(),
  id: z.string(),
  name: z.string(),
  description: z.string(),
  position: z.object({ x: z.number().finite(), y: z.number().finite() }).nullable(),
  wikiTarget: wikiTargetSchema.nullable(),
})
export const graphEdgeSchema: z.ZodType<GraphEdge> = z.object({
  saved: z.boolean().optional(),
  id: z.string(),
  source: z.string(),
  target: z.string(),
  label: z.enum(['extends', 'uses', 'implements', 'is-a', 'part-of', 'requires', 'enables']),
  direction: z.enum(['directed', 'undirected']),
  sourceType: z.enum(['extracted', 'inferred']),
})
export const graphSchema: z.ZodType<Graph> = z.object({
  unprocessedCount: z.number().int().nonnegative().optional(),
  revision: z.string(),
  nodes: z.array(graphNodeSchema),
  edges: z.array(graphEdgeSchema),
  extractions: z.array(extractionSchema),
})
export const conceptSchema: z.ZodType<ConceptDetail> = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  sources: z.array(
    z.object({ sessionId: z.string(), sessionTitle: z.string(), messageId: z.string().nullable() })
  ),
  wikiTarget: wikiTargetSchema.nullable(),
})
const codePoints = (max: number) => (value: string) => [...value].length <= max
export const conceptUpdateSchema = z.object({
  name: z.string().trim().min(1).refine(codePoints(100)),
  description: z.string().refine(codePoints(2000)),
})
export type ConceptUpdate = z.infer<typeof conceptUpdateSchema>
/** Stage 05 opens the reader directly and resolves the appropriate section itself. */
export type ConceptSelection = {
  conceptId: string
  sessionId?: string
  wikiTarget: GraphNode['wikiTarget']
}
export interface GraphAdapter {
  graph(sessionId: string, signal?: AbortSignal): Promise<Graph>
  concept(conceptId: string, sessionId: string, signal?: AbortSignal): Promise<Concept>
  update(conceptId: string, input: ConceptUpdate): Promise<Concept>
  remove(conceptId: string): Promise<void>
  retry(extractionId: string, key: string): Promise<Extraction>
}

export interface GlobalGraphAdapter {
  graph(query: string, signal?: AbortSignal, tag?: string): Promise<Graph>
  concept(conceptId: string, signal?: AbortSignal): Promise<Concept>
}
