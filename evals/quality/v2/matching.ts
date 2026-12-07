import { nodeMatches as originalMatches, normalized, type QualityCase } from '../schema'

type Concept = { id: string; canonicalName: string; aliases?: Array<{ alias: string }> }
// Case-scoped lexical equivalence, never relation-label/direction equivalence.
const EQUIVALENTS: Record<string, string[][]> = {
  'basic-db-index': [['Index', '인덱스', 'Database Index', '데이터베이스 인덱스']],
  'cumulative-transaction-acid': [
    ['Transaction', '트랜잭션', 'Database Transaction', '데이터베이스 트랜잭션'],
  ],
}
export function expandNames(caseId: string, names: string[]): string[] {
  return [
    ...new Set([
      ...names,
      ...(EQUIVALENTS[caseId] ?? [])
        .filter((group) =>
          group.some((n) => names.some((name) => normalized(name) === normalized(n)))
        )
        .flat(),
    ]),
  ]
}
export function nodeMatches(caseId: string, node: Omit<Concept, 'id'>, names: string[]): boolean {
  return originalMatches(node, expandNames(caseId, names))
}
export function selectWikiTarget(c: QualityCase, nodes: Concept[]) {
  const names = expandNames(c.id, c.expected.wikiConcept)
  const candidates = nodes.filter((node) => nodeMatches(c.id, node, names))
  // Embedding (process/representation) vs Embedding Vector (result) is not silently equivalent.
  const reviewCandidates = nodes.filter(
    (node) =>
      c.id.includes('embedding') && originalMatches(node, ['Embedding Vector', '임베딩 벡터'])
  )
  const ambiguous = candidates.length > 1 || reviewCandidates.length > 0
  const status = ambiguous ? 'ambiguous' : candidates.length === 1 ? 'selected' : 'missing'
  return {
    status,
    target: status === 'selected' ? candidates[0] : undefined,
    evidence: {
      expected: c.expected.wikiConcept,
      expanded: names,
      candidates: candidates.map((n) => ({ id: n.id, name: n.canonicalName })),
      reviewCandidates: reviewCandidates.map((n) => ({ id: n.id, name: n.canonicalName })),
      reason: ambiguous
        ? 'Multiple matches or process/vector semantic ambiguity; manual review required'
        : status,
    },
  }
}

type ExpectedRelation = QualityCase['expected']['relations'][number]
type ObservedRelation = {
  label: string
  direction: string
  sourceConcept: Omit<Concept, 'id'>
  targetConcept: Omit<Concept, 'id'>
}
export function relationMatches(
  caseId: string,
  edge: ObservedRelation,
  relation: ExpectedRelation
): boolean {
  if (
    !relation.labels.some((label) => label === edge.label) ||
    relation.direction !== edge.direction
  )
    return false
  const forward =
    nodeMatches(caseId, edge.sourceConcept, relation.source) &&
    nodeMatches(caseId, edge.targetConcept, relation.target)
  const reverse =
    relation.direction === 'undirected' &&
    nodeMatches(caseId, edge.targetConcept, relation.source) &&
    nodeMatches(caseId, edge.sourceConcept, relation.target)
  return forward || reverse
}
