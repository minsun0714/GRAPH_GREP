import type { GraphNode, GraphEdge } from './contracts'
import type { Point } from './layout'

export type LayoutBounds = { width: number; height: number }
const STEP_X = 240
const GAP = 100

// Reserve enough space for wrapped labels, including the 100-character API limit.
function rowHeight(nodes: GraphNode[]) {
  return Math.max(
    150,
    ...nodes.map((node) => {
      const units = [...node.name].reduce(
        (sum, char) => sum + (char.charCodeAt(0) > 255 ? 1 : 0.55),
        0
      )
      return Math.ceil(units / 7.5) * 24 + 88
    })
  )
}
function extent(points: Point[], stepY: number) {
  return {
    left: Math.min(...points.map((p) => p.x)),
    top: Math.min(...points.map((p) => p.y)),
    right: Math.max(...points.map((p) => p.x)) + STEP_X,
    bottom: Math.max(...points.map((p) => p.y)) + stepY,
  }
}

/** Stable, bounded work: compact connected components, then pack them to the canvas aspect. */
export function clusterLayout(
  nodes: GraphNode[],
  edges: GraphEdge[],
  previous: Record<string, Point>,
  bounds: LayoutBounds
): Record<string, Point> {
  if (!nodes.length) return {}
  const aspect = Math.max(0.35, Math.min(3, bounds.width / Math.max(1, bounds.height)))
  const stepY = rowHeight(nodes)
  const neighbors = new Map(nodes.map((node) => [node.id, new Set<string>()]))
  for (const edge of edges) {
    if (edge.source === edge.target || !neighbors.has(edge.source) || !neighbors.has(edge.target))
      continue
    neighbors.get(edge.source)!.add(edge.target)
    neighbors.get(edge.target)!.add(edge.source)
  }
  const order = (a: string, b: string) =>
    neighbors.get(b)!.size - neighbors.get(a)!.size || a.localeCompare(b)
  const remaining = new Set([...neighbors.keys()].sort(order))
  const groups: { points: Record<string, Point>; width: number; height: number }[] = []
  while (remaining.size) {
    const ids = [remaining.values().next().value!]
    remaining.delete(ids[0])
    for (let i = 0; i < ids.length; i++) {
      for (const id of [...neighbors.get(ids[i])!].sort(order)) {
        if (remaining.delete(id)) ids.push(id)
      }
    }
    const columns = Math.min(
      ids.length,
      Math.max(
        ids.length >= 3 ? 2 : 1,
        Math.round(Math.sqrt((ids.length * aspect * stepY) / STEP_X))
      )
    )
    const rows = Math.ceil(ids.length / columns)
    const cells = Array.from({ length: rows * columns }, (_, i) => ({
      x: (i % columns) * STEP_X,
      y: Math.floor(i / columns) * stepY,
    }))
    const center = { x: ((columns - 1) * STEP_X) / 2, y: ((rows - 1) * stepY) / 2 }
    const points: Record<string, Point> = {}
    for (const id of ids) {
      const connected = [...neighbors.get(id)!].flatMap((other) =>
        points[other] ? [points[other]] : []
      )
      const score = (p: Point) =>
        connected.reduce(
          (sum, other) => sum + Math.hypot((p.x - other.x) / STEP_X, (p.y - other.y) / stepY),
          0
        ) +
        0.1 * Math.hypot((p.x - center.x) / STEP_X, (p.y - center.y) / stepY)
      let best = 0
      for (let i = 1; i < cells.length; i++) if (score(cells[i]) < score(cells[best])) best = i
      points[id] = cells.splice(best, 1)[0]
    }
    const box = extent(Object.values(points), stepY)
    for (const p of Object.values(points)) {
      p.x -= box.left
      p.y -= box.top
    }
    groups.push({ points, width: box.right - box.left, height: box.bottom - box.top })
  }
  groups.sort((a, b) => b.height - a.height || b.width - a.width)
  const area = groups.reduce((sum, group) => sum + (group.width + GAP) * (group.height + GAP), 0)
  const widest = Math.max(...groups.map((group) => group.width))
  const target = Math.max(widest, Math.sqrt(area * aspect))
  const proposed: Record<string, Point> = {}
  let x = 0,
    y = 0,
    row = 0
  for (const group of groups) {
    if (x && x + group.width > target) {
      x = 0
      y += row + GAP
      row = 0
    }
    for (const [id, p] of Object.entries(group.points)) proposed[id] = { x: x + p.x, y: y + p.y }
    x += group.width + GAP
    row = Math.max(row, group.height)
  }
  const result: Record<string, Point> = {}
  for (const node of nodes) {
    const known = previous[node.id] ?? node.position
    if (known) result[node.id] = known
  }
  if (!Object.keys(result).length) return proposed

  // Keep all known positions (including manual drags); grow into nearby free space.
  for (const node of [...nodes].sort((a, b) => order(a.id, b.id))) {
    if (result[node.id]) continue
    const occupied = Object.values(result)
    const box = extent(occupied, stepY)
    const connected = [...neighbors.get(node.id)!].flatMap((id) => (result[id] ? [result[id]] : []))
    const anchor = connected.length
      ? {
          x: connected.reduce((sum, p) => sum + p.x, 0) / connected.length,
          y: connected.reduce((sum, p) => sum + p.y, 0) / connected.length,
        }
      : { x: (box.left + box.right - STEP_X) / 2, y: (box.top + box.bottom - stepY) / 2 }
    let best: Point | undefined
    let bestScore = Infinity
    // A growing perimeter guarantees a free slot, even around arbitrarily dragged nodes.
    for (let ring = 0; !best || ring <= 3; ring++) {
      for (let dx = -ring; dx <= ring; dx++) {
        for (let dy = -ring; dy <= ring; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue
          const point = { x: anchor.x + dx * STEP_X, y: anchor.y + dy * stepY }
          if (
            occupied.some(
              (p) => Math.abs(p.x - point.x) < 200 && Math.abs(p.y - point.y) < stepY - 32
            )
          )
            continue
          const width = Math.max(box.right, point.x + STEP_X) - Math.min(box.left, point.x)
          const height = Math.max(box.bottom, point.y + stepY) - Math.min(box.top, point.y)
          const distance = connected.length
            ? connected.reduce(
                (sum, p) => sum + Math.hypot((p.x - point.x) / STEP_X, (p.y - point.y) / stepY),
                0
              ) / connected.length
            : Math.hypot(dx, dy)
          const score =
            distance +
            (2 * Math.max(width / Math.sqrt(aspect), height * Math.sqrt(aspect))) / STEP_X
          if (score < bestScore) {
            bestScore = score
            best = point
          }
        }
      }
    }
    result[node.id] = best!
  }
  return result
}
