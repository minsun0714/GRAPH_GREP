import { expect, it } from 'vitest'
import { expandNames, nodeMatches, selectWikiTarget, relationMatches } from './matching'
import { datasetSchema } from '../schema'
import dataset from '../dataset.json'
const cases = datasetSchema.parse(dataset).cases
const index = cases.find((c) => c.id === 'basic-db-index')!
it('selects a unique Database Index using case-scoped equivalent names', () => {
  expect(selectWikiTarget(index, [{ id: '1', canonicalName: 'Database Index' }]).target?.id).toBe(
    '1'
  )
  expect(expandNames('unrelated', ['Index'])).toEqual(['Index'])
  expect(
    nodeMatches('cumulative-transaction-acid', { canonicalName: 'Database Transaction' }, [
      'Transaction',
    ])
  ).toBe(true)
})
it('never chooses the first of duplicate matching nodes', () => {
  const result = selectWikiTarget(index, [
    { id: '1', canonicalName: 'Index' },
    { id: '2', canonicalName: 'Database Index' },
  ])
  expect(result.status).toBe('ambiguous')
  expect(result.target).toBeUndefined()
})
it('marks process versus vector ambiguity instead of passing it', () => {
  const c = cases.find((c) => c.id === 'cumulative-embedding-cosine')!
  expect(selectWikiTarget(c, [{ id: '1', canonicalName: 'Embedding Vector' }]).status).toBe(
    'ambiguous'
  )
  expect(
    selectWikiTarget(c, [
      { id: '1', canonicalName: 'Embedding Vector', aliases: [{ alias: 'Embedding' }] },
    ]).status
  ).toBe('ambiguous')
})
it('does not merge related but distinct concepts', () => {
  for (const [name, expected] of [
    ['Hash Table', 'Hash Function'],
    ['Isolation Level', 'Isolation'],
    ['React Native', 'React'],
  ]) {
    expect(nodeMatches('cumulative-transaction-acid', { canonicalName: name }, [expected])).toBe(
      false
    )
  }
  expect(selectWikiTarget(index, [{ id: '1', canonicalName: 'B-tree' }]).status).toBe('missing')
})

it('preserves relation labels and direction; only undirected endpoints may swap', () => {
  const edge = {
    label: 'uses',
    direction: 'directed',
    sourceConcept: { canonicalName: 'Dictionary' },
    targetConcept: { canonicalName: 'Hash Table' },
  }
  const expected = {
    source: ['Dictionary'],
    target: ['Hash Table'],
    labels: ['uses'] as const,
    direction: 'directed' as const,
  }
  const relation = { ...expected, labels: [...expected.labels] }
  expect(relationMatches('test', edge, relation)).toBe(true)
  expect(relationMatches('test', { ...edge, label: 'implements' }, relation)).toBe(false)
  expect(
    relationMatches(
      'test',
      { ...edge, sourceConcept: edge.targetConcept, targetConcept: edge.sourceConcept },
      relation
    )
  ).toBe(false)
  expect(relationMatches('test', { ...edge, direction: 'undirected' }, relation)).toBe(false)
  expect(
    relationMatches(
      'test',
      {
        ...edge,
        direction: 'undirected',
        sourceConcept: edge.targetConcept,
        targetConcept: edge.sourceConcept,
      },
      { ...relation, direction: 'undirected' }
    )
  ).toBe(true)
})
