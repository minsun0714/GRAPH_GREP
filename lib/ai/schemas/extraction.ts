import { z } from 'zod'

export const RELATION_TYPES = [
  'extends',
  'uses',
  'implements',
  'is-a',
  'part-of',
  'requires',
  'enables',
] as const

export type RelationTypeValue = (typeof RELATION_TYPES)[number]

export const ExtractionSchema = z.object({
  concepts: z.array(
    z.object({
      name: z.string().min(1).max(100),
      canonicalName: z.string().min(1).max(100),
      // .default() → required 제외되어 OpenAI Structured Outputs 거부. 명시적 required 문자열로.
      description: z.string().max(2000),
      // .optional() → required 제외. nullable()로 null 허용하되 required 유지.
      isSameAs: z.string().nullable(),
    })
  ),
  relations: z.array(
    z.object({
      source: z.string().min(1),
      target: z.string().min(1),
      label: z.enum(RELATION_TYPES),
      direction: z.enum(['directed', 'undirected']),
      sourceType: z.literal('extracted'),
    })
  ),
})

export type ExtractionResult = z.infer<typeof ExtractionSchema>
