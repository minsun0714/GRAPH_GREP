import { describe, expect, it } from 'vitest'
import { placeNodes, uniqueEdges } from './layout'
import type { GraphNode, GraphEdge } from './contracts'
const nodes: GraphNode[] = ['a', 'b', 'c'].map((id) => ({
  id,
  name: id,
  description: '',
  wikiTarget: null,
  position: null,
}))
describe('incremental layout', () => {
  it('does not move existing nodes when adding, deleting or reordering nodes', () => {
    const first = placeNodes(nodes.slice(0, 2), {})
    first.a = { x: 700, y: -100 }
    const next = placeNodes([...nodes].reverse(), first)
    expect(next.a).toEqual(first.a)
    expect(next.b).toEqual(first.b)
    expect(placeNodes([nodes[1]], next).b).toEqual(first.b)
  })
  it('deduplicates undirected semantic edges and drops dangling edges', () => {
    const edge: GraphEdge = {
      id: 'e',
      source: 'a',
      target: 'b',
      label: 'uses',
      direction: 'undirected',
      sourceType: 'extracted',
    }
    expect(
      uniqueEdges(
        [
          edge,
          { ...edge, id: '2', source: 'b', target: 'a' },
          { ...edge, id: '3', target: 'missing' },
        ],
        nodes
      )
    ).toEqual([edge])
  })
})
