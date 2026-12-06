export function normalizeCanonicalName(name: string): string {
  return name.trim().toLowerCase()
}

export function normalizeRelationIds(
  sourceId: string,
  targetId: string,
  direction: 'directed' | 'undirected'
): { sourceConceptId: string; targetConceptId: string } {
  if (direction === 'undirected' && sourceId > targetId) {
    return { sourceConceptId: targetId, targetConceptId: sourceId }
  }
  return { sourceConceptId: sourceId, targetConceptId: targetId }
}
