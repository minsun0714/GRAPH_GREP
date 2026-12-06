import { createHash } from 'node:crypto'
import { topicWhere } from '@/lib/tags/model'
import { prisma } from '@/lib/db'
import { computeWikiTargetForNodes } from '@/lib/wiki/target'
import { graphEdgeSchema } from '@/hooks/graph/contracts'
import type { Graph, GraphEdge } from '@/types/api'

const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')

/** A read-only, complete snapshot. Never merge Concept identities during reads. */
export async function getGlobalGraph(userId: string, query: string, tag = ''): Promise<Graph> {
  return prisma.$transaction(
    async (db) => {
      const [concepts, relations] = await Promise.all([
        db.concept.findMany({
          where: { userId, savedAt: { not: null }, ...topicWhere(tag) },
          orderBy: { id: 'asc' },
          include: {
            wikiJobs: {
              orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
              take: 1,
              select: { status: true },
            },
            aliases: { orderBy: { id: 'asc' }, select: { alias: true } },
            sessionConcepts: {
              where: { session: { userId } },
              orderBy: { sessionId: 'asc' },
              select: { session: { select: { id: true, title: true } } },
            },
          },
        }),
        db.conceptRelation.findMany({
          where: {
            userId,
            savedAt: { not: null },
            sourceConcept: { userId, savedAt: { not: null } },
            targetConcept: { userId, savedAt: { not: null } },
          },
          orderBy: { id: 'asc' },
        }),
      ])

      const needle = query.toLowerCase()
      const matches = concepts.filter((concept) =>
        [concept.canonicalName, ...concept.aliases.map(({ alias }) => alias)].some((name) =>
          name.toLowerCase().includes(needle)
        )
      )
      const targets = await computeWikiTargetForNodes(
        userId,
        matches.map(({ id }) => id),
        undefined,
        db
      )
      const nodes = matches.map((concept) => ({
        id: concept.id,
        saved: true,
        knowledgeStatus: targets.has(concept.id)
          ? ('ready' as const)
          : ['pending', 'running', 'failed'].includes(concept.wikiJobs[0]?.status ?? '')
            ? (concept.wikiJobs[0].status as 'pending' | 'running' | 'failed')
            : undefined,
        name: concept.canonicalName,
        description: concept.description,
        position: null,
        wikiTarget: targets.get(concept.id) ?? null,
      }))
      const ids = new Set(nodes.map(({ id }) => id))
      const unique = new Map<string, GraphEdge>()
      for (const relation of relations) {
        if (!ids.has(relation.sourceConceptId) || !ids.has(relation.targetConceptId)) continue
        let source = relation.sourceConceptId,
          target = relation.targetConceptId
        if (relation.direction === 'undirected' && source > target)
          [source, target] = [target, source]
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
      // Inject targets before hashing; wiki linkage and target changes affect revision.
      // Aliases and source titles/links also invalidate selected concept details.
      const revision = hash({
        ...snapshot,
        metadata: matches.map((concept) => ({
          id: concept.id,
          saved: true,
          knowledgeStatus: targets.has(concept.id)
            ? ('ready' as const)
            : ['pending', 'running', 'failed'].includes(concept.wikiJobs[0]?.status ?? '')
              ? (concept.wikiJobs[0].status as 'pending' | 'running' | 'failed')
              : undefined,
          aliases: concept.aliases,
          sources: concept.sessionConcepts,
        })),
      })
      return { revision, ...snapshot }
    },
    { isolationLevel: 'RepeatableRead' }
  )
}
