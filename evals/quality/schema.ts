import { z } from 'zod'
import { RELATION_TYPES } from '@/lib/ai/schemas/extraction'
const names = z.array(z.string().min(1)).min(1)
export const caseSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    category: z.enum(['basic', 'alias', 'cumulative', 'misconception', 'failure']),
    title: z.string(),
    seeds: z.array(z.object({ name: z.string(), aliases: z.array(z.string()) })),
    turns: z
      .array(
        z.object({
          session: z.number().int().nonnegative(),
          question: z.string().min(1),
          fixedAnswer: z.string().min(1),
        })
      )
      .min(1)
      .max(2),
    expected: z.object({
      requiredConcepts: z.array(names).min(1),
      relations: z.array(
        z.object({
          source: names,
          target: names,
          labels: z.array(z.enum(RELATION_TYPES)).min(1),
          direction: z.enum(['directed', 'undirected']),
        })
      ),
      wikiConcept: names,
      mustExplain: z.array(z.string()).min(1),
      forbiddenClaims: z.array(z.string()),
      reuseSeeds: z.array(z.string()),
    }),
    fault: z.enum(['extraction-timeout', 'wiki-timeout', 'duplicate-delivery']).optional(),
  })
  .strict()
export const datasetSchema = z
  .object({ version: z.literal('1.0.0'), cases: z.array(caseSchema).length(20) })
  .superRefine((data, ctx) => {
    if (new Set(data.cases.map((c) => c.id)).size !== 20)
      ctx.addIssue({ code: 'custom', message: 'Duplicate case id' })
    for (const [category, count] of Object.entries({
      basic: 6,
      alias: 4,
      cumulative: 4,
      misconception: 3,
      failure: 3,
    }))
      if (data.cases.filter((c) => c.category === category).length !== count)
        ctx.addIssue({ code: 'custom', message: `Wrong category count: ${category}` })
    for (const c of data.cases) {
      if ((c.category === 'failure') !== Boolean(c.fault))
        ctx.addIssue({ code: 'custom', message: `Invalid fault: ${c.id}` })
      if (c.expected.reuseSeeds.some((n) => !c.seeds.some((s) => s.name === n)))
        ctx.addIssue({ code: 'custom', message: `Unknown seed: ${c.id}` })
    }
    if (new Set(data.cases.filter((c) => c.fault).map((c) => c.fault)).size !== 3)
      ctx.addIssue({ code: 'custom', message: 'Missing fault type' })
  })
export type QualityCase = z.infer<typeof caseSchema>
export const normalized = (name: string) =>
  name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s.()_-]/gu, '')
export const matches = (name: string, aliases: string[]) =>
  aliases.some((alias) => normalized(alias) === normalized(name))

export function nodeMatches(
  node: { canonicalName: string; aliases?: Array<{ alias: string }> },
  names: string[]
): boolean {
  return (
    matches(node.canonicalName, names) ||
    Boolean(node.aliases?.some((alias) => matches(alias.alias, names)))
  )
}
