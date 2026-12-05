import { MarkerType } from '@xyflow/react'
import type { Graph } from './contracts'
import type { RelationFlowEdge } from './flowTypes'
import { uniqueEdges } from './layout'
/** Same relation presentation for session and future global canvases. */
export function createFlowEdges(graph: Graph): RelationFlowEdge[] {
  const names = new Map(graph.nodes.map((node) => [node.id, node.name]))
  return uniqueEdges(graph.edges, graph.nodes).map((edge) => ({
    ...edge,
    type: 'smoothstep',
    data: { inferred: edge.sourceType === 'inferred' },
    markerEnd: edge.direction === 'directed' ? { type: MarkerType.ArrowClosed } : undefined,
    className: edge.sourceType === 'inferred' ? 'gg-relation-inferred' : '',
    label: edge.label,
    ariaLabel: `${names.get(edge.source)} ${edge.label} ${names.get(edge.target)}, ${edge.direction === 'directed' ? '방향 있음' : '방향 없음'}, ${edge.sourceType === 'inferred' ? '추론 관계' : '추출 관계'}`,
  }))
}
