import type { GraphNode, GraphEdge } from './contracts'
export type Point = { x: number; y: number }
export type GraphView = {
  positions: Record<string, Point>
  viewport?: { x: number; y: number; zoom: number }
}

function componentLayout(ids: string[], edges: GraphEdge[]): Record<string, Point> {
  const neighbors = new Map(ids.map((id) => [id, new Set<string>()]))
  for (const edge of edges) {
    if (edge.source === edge.target) continue
    neighbors.get(edge.source)?.add(edge.target)
    neighbors.get(edge.target)?.add(edge.source)
  }
  const hub = [...ids].sort((a, b) => neighbors.get(b)!.size - neighbors.get(a)!.size)[0]
  if (ids.length > 3 && neighbors.get(hub)!.size >= ids.length - 1) {
    const leaves = ids.filter((id) => id !== hub)
    // Four diagonal neighbors keep the common five-concept hub readable in a narrow pane.
    if (leaves.length === 4) {
      return Object.fromEntries([
        [hub, { x: 110, y: 155 }],
        ...leaves.map((id, i) => [id, { x: (i % 2) * 220, y: Math.floor(i / 2) * 310 }]),
      ])
    }
    const radius = Math.max(235, leaves.length * 42)
    return Object.fromEntries([
      [hub, { x: radius, y: radius }],
      ...leaves.map((id, i) => {
        const angle = (i * Math.PI * 2) / leaves.length - Math.PI / 2
        return [id, { x: radius + Math.cos(angle) * radius, y: radius + Math.sin(angle) * radius }]
      }),
    ])
  }
  const incoming = new Map(ids.map((id) => [id, 0]))
  const ranks = new Map(ids.map((id) => [id, 0]))
  for (const edge of edges) incoming.set(edge.target, (incoming.get(edge.target) ?? 0) + 1)
  const queue = ids.filter((id) => incoming.get(id) === 0)
  for (let i = 0; i < queue.length; i++) {
    for (const edge of edges.filter((edge) => edge.source === queue[i])) {
      ranks.set(edge.target, Math.max(ranks.get(edge.target)!, ranks.get(edge.source)! + 1))
      incoming.set(edge.target, incoming.get(edge.target)! - 1)
      if (incoming.get(edge.target) === 0) queue.push(edge.target)
    }
  }
  if (queue.length !== ids.length || edges.some((edge) => edge.direction === 'undirected')) {
    const radius = Math.max(160, ids.length * 38)
    return Object.fromEntries(
      ids.map((id, i) => [
        id,
        {
          x: radius + Math.cos((i * Math.PI * 2) / ids.length - Math.PI / 2) * radius,
          y: radius + Math.sin((i * Math.PI * 2) / ids.length - Math.PI / 2) * radius,
        },
      ])
    )
  }
  const result: Record<string, Point> = {}
  for (const rank of new Set(ranks.values())) {
    const row = ids.filter((id) => ranks.get(id) === rank)
    row.forEach((id, index) => {
      result[id] = { x: (index - (row.length - 1) / 2) * 220, y: rank * 155 }
    })
  }
  return result
}

function initialLayout(nodes: GraphNode[], edges: GraphEdge[]): Record<string, Point> {
  const remaining = new Set(nodes.map((node) => node.id))
  const result: Record<string, Point> = {}
  let offset = 0
  while (remaining.size) {
    const ids = [remaining.values().next().value as string]
    remaining.delete(ids[0])
    for (let i = 0; i < ids.length; i++) {
      for (const edge of edges) {
        if (edge.source !== ids[i] && edge.target !== ids[i]) continue
        const neighbor = edge.source === ids[i] ? edge.target : edge.source
        if (remaining.delete(neighbor)) ids.push(neighbor)
      }
    }
    const local = componentLayout(
      ids,
      edges.filter((edge) => ids.includes(edge.source) && ids.includes(edge.target))
    )
    const minX = Math.min(...Object.values(local).map((point) => point.x))
    for (const id of ids) result[id] = { x: local[id].x - minX, y: local[id].y + offset }
    offset += Math.max(...Object.values(local).map((point) => point.y)) + 180
  }
  return result
}

/** Topology determines the first view; incremental extraction never moves known nodes. */
export function placeNodes(
  nodes: GraphNode[],
  previous: Record<string, Point>,
  sourceEdges: GraphEdge[] = []
): Record<string, Point> {
  const edges = uniqueEdges(sourceEdges, nodes)
  const proposed = initialLayout(nodes, edges)
  const result: Record<string, Point> = {}
  for (const node of nodes) {
    const known = previous[node.id] ?? node.position
    if (known) result[node.id] = known
  }
  const incremental = Object.keys(result).length > 0
  for (const node of nodes) {
    if (result[node.id]) continue
    let point = proposed[node.id]
    const relation = edges.find(
      (edge) =>
        (edge.target === node.id && result[edge.source]) ||
        (edge.source === node.id && result[edge.target])
    )
    if (incremental && relation) {
      const anchor = result[relation.source === node.id ? relation.target : relation.source]
      point = { x: anchor.x, y: anchor.y + (relation.target === node.id ? 155 : -155) }
    }
    const origin = point
    let attempt = 0
    while (
      Object.values(result).some(
        (other) => Math.abs(other.x - point.x) < 195 && Math.abs(other.y - point.y) < 100
      )
    ) {
      attempt++
      point = { x: origin.x + (attempt % 2 ? 1 : -1) * Math.ceil(attempt / 2) * 220, y: origin.y }
    }
    result[node.id] = point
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
