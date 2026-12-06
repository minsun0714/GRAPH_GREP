import { describe, expect, it } from 'vitest'
import { clusterLayout } from './clusterLayout'
import type { GraphNode, GraphEdge } from './contracts'
const nodes = (count: number): GraphNode[] =>
  Array.from({ length: count }, (_, i) => ({
    id: String(i),
    name: `개념 ${i}`,
    description: '',
    wikiTarget: null,
    position: null,
  }))
const edge = (source: string, target: string): GraphEdge => ({
  id: `${source}-${target}`,
  source,
  target,
  label: 'uses',
  direction: 'directed',
  sourceType: 'extracted',
})
const wide = { width: 1440, height: 800 }
function dimensions(points: Record<string, { x: number; y: number }>) {
  const values = Object.values(points)
  return {
    width: Math.max(...values.map((p) => p.x)) - Math.min(...values.map((p) => p.x)) + 160,
    height: Math.max(...values.map((p) => p.y)) - Math.min(...values.map((p) => p.y)) + 56,
  }
}
function noOverlap(points: Record<string, { x: number; y: number }>) {
  const values = Object.values(points)
  values.forEach((p, i) =>
    values
      .slice(i + 1)
      .forEach((q) => expect(Math.abs(p.x - q.x) >= 200 || Math.abs(p.y - q.y) >= 118).toBe(true))
  )
}
describe('global cluster layout', () => {
  it('uses both axes for long chains, cycles and disconnected concepts', () => {
    const list = nodes(24)
    for (const edges of [
      [],
      list.slice(1).map((n, i) => edge(String(i), n.id)),
      list.map((n, i) => edge(n.id, String((i + 1) % list.length))),
    ]) {
      const points = clusterLayout(list, edges, {}, wide)
      const size = dimensions(points)
      expect(size.width / size.height).toBeGreaterThan(0.9)
      expect(size.width / size.height).toBeLessThan(3)
      noOverlap(points)
    }
  })
  it('packs separate connected groups without overlap and adapts to portrait screens', () => {
    const list = nodes(30)
    const edges = list
      .filter((_, i) => i % 5 !== 0)
      .map((n) => edge(String(Math.floor(Number(n.id) / 5) * 5), n.id))
    const desktop = clusterLayout(list, edges, {}, wide)
    const mobile = clusterLayout(list, edges, {}, { width: 390, height: 720 })
    expect(dimensions(desktop).width).toBeGreaterThan(dimensions(mobile).width)
    expect(dimensions(desktop).height).toBeLessThan(dimensions(mobile).height)
    noOverlap(desktop)
    noOverlap(mobile)
    expect(clusterLayout([...list].reverse(), [...edges].reverse(), {}, wide)).toEqual(desktop)
  })
  it('preserves dragged positions and uses free space for incremental neighbors', () => {
    const list = nodes(12)
    const previous = clusterLayout(list.slice(0, 4), [], {}, wide)
    previous['0'] = { x: -700, y: -250 }
    const edges = list.slice(4).map((n) => edge('1', n.id))
    const next = clusterLayout(list, edges, previous, wide)
    for (const id of Object.keys(previous)) expect(next[id]).toEqual(previous[id])
    noOverlap(next)
    expect(new Set(list.slice(4).map((n) => next[n.id].x)).size).toBeGreaterThan(2)
    expect(clusterLayout(list.slice(0, 3).reverse(), edges, next, wide)['0']).toEqual(previous['0'])
  })
  it('handles empty, dangling, self and duplicate edges, and reserves space for long labels', () => {
    expect(clusterLayout([], [], {}, wide)).toEqual({})
    const list = nodes(12).map((n) => ({ ...n, name: '긴개념이름'.repeat(20) }))
    const points = clusterLayout(
      list,
      [edge('0', '0'), edge('0', 'missing'), edge('0', '1'), edge('0', '1')],
      {},
      wide
    )
    noOverlap(points)
    const values = Object.values(points)
    values.forEach((p, i) =>
      values
        .slice(i + 1)
        .forEach((q) => expect(Math.abs(p.x - q.x) >= 200 || Math.abs(p.y - q.y) >= 350).toBe(true))
    )
  })
})
