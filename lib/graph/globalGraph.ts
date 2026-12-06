import { createHash } from 'node:crypto'
import { prisma } from '@/lib/db'
import { graphEdgeSchema } from '@/hooks/graph/contracts'
import type { Graph, GraphEdge } from '@/types/api'

const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')

/** A read-only, complete snapshot. Never merge Concept identities during reads. */
export async function getGlobalGraph(userId: string, query: string): Promise<Graph> {
  const [concepts, relations] = await prisma.$transaction(
    [
      prisma.concept.findMany({
        where: { userId },
        orderBy: { id: 'asc' },
        include: {
          aliases: { orderBy: { id: 'asc' }, select: { alias: true } },
          sessionConcepts: {
            where: { session: { userId } },
            orderBy: { sessionId: 'asc' },
            select: { session: { select: { id: true, title: true } } },
          },
        },
      }),
      prisma.conceptRelation.findMany({
        where: { userId, sourceConcept: { userId }, targetConcept: { userId } },
        orderBy: { id: 'asc' },
      }),
    ],
    { isolationLevel: 'RepeatableRead' }
  )

  const needle = query.toLowerCase()
  const matches = concepts.filter((concept) =>
    [concept.canonicalName, ...concept.aliases.map(({ alias }) => alias)].some((name) =>
      name.toLowerCase().includes(needle)
    )
  )
  const nodes = matches.map((concept) => ({
    id: concept.id,
    name: concept.canonicalName,
    description: concept.description,
    position: null,
    wikiTarget: null,
  }))
  const ids = new Set(nodes.map(({ id }) => id))
  const unique = new Map<string, GraphEdge>()
  for (const relation of relations) {
    if (!ids.has(relation.sourceConceptId) || !ids.has(relation.targetConceptId)) continue
    let source = relation.sourceConceptId,
      target = relation.targetConceptId
    if (relation.direction === 'undirected' && source > target) [source, target] = [target, source]
    const key = [source, target, relation.label, relation.direction, relation.sourceType]
    const id = `global-${hash(key)}`
    unique.set(
      id,
      graphEdgeSchema.parse({
        id,
        source,
        target,
        label: relation.label,
        direction: relation.direction,
        sourceType: relation.sourceType,
      })
    )
  }
  const edges = [...unique.values()].sort((a, b) => a.id.localeCompare(b.id))
  const snapshot = { nodes, edges, extractions: [] }
  // Hash DTOs, not just IDs: future wikiTarget integration is included automatically.
  // Aliases and source titles/links also invalidate selected concept details.
  const revision = hash({
    ...snapshot,
    metadata: matches.map((concept) => ({
      id: concept.id,
      aliases: concept.aliases,
      sources: concept.sessionConcepts,
    })),
  })
  return { revision, ...snapshot }
}
