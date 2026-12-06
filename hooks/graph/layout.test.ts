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

const relation = (source: string, target: string): GraphEdge => ({
  id: `${source}-${target}`,
  source,
  target,
  label: 'uses',
  direction: 'directed',
  sourceType: 'extracted',
})
describe('topology-aware layout', () => {
  it('places a directed chain in successive levels', () => {
    const points = placeNodes(nodes, {}, [relation('a', 'b'), relation('b', 'c')])
    expect(points.a.y).toBeLessThan(points.b.y)
    expect(points.b.y).toBeLessThan(points.c.y)
    expect(points.a.x).toBe(points.c.x)
  })
  it('centers a hub among its neighbors', () => {
    const extended = [...nodes, { ...nodes[0], id: 'd' }, { ...nodes[0], id: 'e' }]
    const points = placeNodes(
      extended,
      {},
      ['b', 'c', 'd', 'e'].map((id) => relation('a', id))
    )
    for (const id of ['b', 'c', 'd', 'e']) {
      expect(Math.hypot(points[id].x - points.a.x, points[id].y - points.a.y)).toBeCloseTo(
        Math.hypot(110, 155)
      )
    }
  })
  it('handles cycles, disconnected nodes and preserved coordinates without collisions', () => {
    const edges = [relation('a', 'b'), relation('b', 'c'), relation('c', 'a')]
    const first = placeNodes(nodes, {}, edges)
    const next = placeNodes([...nodes, { ...nodes[0], id: 'd' }], first, edges)
    for (const node of nodes) expect(next[node.id]).toEqual(first[node.id])
    const points = Object.values(next)
    points.forEach((point, i) =>
      points.slice(i + 1).forEach((other) => {
        expect(Math.abs(point.x - other.x) >= 195 || Math.abs(point.y - other.y) >= 100).toBe(true)
      })
    )
  })
})
