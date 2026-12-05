import type { GraphNode, GraphEdge } from './contracts'
export type Point = { x: number; y: number }
export type GraphView = {
  positions: Record<string, Point>
  viewport?: { x: number; y: number; zoom: number }
}
/** Stable incremental slots: existing coordinates are never recalculated on extraction. */
export function placeNodes(
  nodes: GraphNode[],
  previous: Record<string, Point>
): Record<string, Point> {
  const result: Record<string, Point> = {}
  const occupied: Point[] = Object.values(previous)
  for (const node of nodes) {
    const known = previous[node.id] ?? node.position
    if (known) {
      result[node.id] = known
      occupied.push(known)
    }
  }
  let slot = 0
  for (const node of nodes) {
    if (result[node.id]) continue
    let point: Point
    do {
      point = { x: (slot % 2) * 280, y: Math.floor(slot / 2) * 180 }
      slot++
    } while (occupied.some((p) => Math.abs(p.x - point.x) < 210 && Math.abs(p.y - point.y) < 105))
    result[node.id] = point
    occupied.push(point)
  }
  return result
}
export function uniqueEdges(edges: GraphEdge[], nodes: GraphNode[]): GraphEdge[] {
  const ids = new Set(nodes.map((node) => node.id))
  const seen = new Set<string>()
  return edges.filter((edge) => {
    if (!ids.has(edge.source) || !ids.has(edge.target)) return false
    const ends =
      edge.direction === 'undirected'
        ? [edge.source, edge.target].sort()
        : [edge.source, edge.target]
    const key = JSON.stringify([...ends, edge.label, edge.direction, edge.sourceType])
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
