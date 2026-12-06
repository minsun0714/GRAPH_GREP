import { describe, it, expect } from 'vitest'
import { normalizeRelationIds } from './normalize'

describe('normalizeRelationIds', () => {
  it('preserves source and target order for directed relations', () => {
    expect(normalizeRelationIds('a', 'b', 'directed')).toEqual({
      sourceConceptId: 'a',
      targetConceptId: 'b',
    })
    // Reversed directed edge is a distinct relation — IDs must NOT be swapped
    expect(normalizeRelationIds('b', 'a', 'directed')).toEqual({
      sourceConceptId: 'b',
      targetConceptId: 'a',
    })
  })

  it('sorts undirected endpoints so the lexicographically smaller ID is always source', () => {
    // When source > target → swap
    expect(normalizeRelationIds('b', 'a', 'undirected')).toEqual({
      sourceConceptId: 'a',
      targetConceptId: 'b',
    })
    // Already canonical → no swap
    expect(normalizeRelationIds('a', 'b', 'undirected')).toEqual({
      sourceConceptId: 'a',
      targetConceptId: 'b',
    })
  })

  it('is idempotent: normalizing an already-normalized undirected pair is a no-op', () => {
    const first = normalizeRelationIds('z', 'a', 'undirected')
    const second = normalizeRelationIds(first.sourceConceptId, first.targetConceptId, 'undirected')
    expect(second).toEqual(first)
  })

  it('cuid-style IDs (lowercase alphanumeric) sort consistently', () => {
    // CUID-shaped identifiers also retain the same deterministic ordering
    const a = 'cm000000000000000000000000'
    const b = 'cm999999999999999999999999'
    expect(normalizeRelationIds(b, a, 'undirected')).toEqual({
      sourceConceptId: a,
      targetConceptId: b,
    })
    expect(normalizeRelationIds(a, b, 'undirected')).toEqual({
      sourceConceptId: a,
      targetConceptId: b,
    })
  })
})
