import { MarkerType } from '@xyflow/react'
import type { Graph } from './contracts'
import type { RelationFlowEdge } from './flowTypes'
import { type Point, uniqueEdges } from './layout'
export const RELATION_LABELS: Record<string, string> = {
  uses: '사용',
  extends: '확장',
  implements: '구현',
  'is-a': '일종',
  'part-of': '구성 요소',
  requires: '필요',
  enables: '가능하게 함',
}
/** Same relation presentation for session and future global canvases. */
export function createFlowEdges(
  graph: Graph,
  positions: Record<string, Point> = {},
  focusedId: string | null = null
): RelationFlowEdge[] {
  const names = new Map(graph.nodes.map((node) => [node.id, node.name]))
  return uniqueEdges(graph.edges, graph.nodes).map((edge) => ({
    ...edge,
    type: 'default',
    ...relationHandles(positions[edge.source], positions[edge.target]),
    data: { inferred: edge.sourceType === 'inferred' },
    markerEnd: edge.direction === 'directed' ? { type: MarkerType.ArrowClosed } : undefined,
    className: [
      edge.sourceType === 'inferred' ? 'gg-relation-inferred' : '',
      focusedId
        ? edge.source === focusedId || edge.target === focusedId
          ? 'gg-relation-related'
          : 'gg-relation-muted'
        : '',
    ]
      .filter(Boolean)
      .join(' '),
    label:
      focusedId && (edge.source === focusedId || edge.target === focusedId)
        ? (RELATION_LABELS[edge.label] ?? edge.label)
        : undefined,
    ariaLabel: `${names.get(edge.source)} ${RELATION_LABELS[edge.label] ?? edge.label} ${names.get(edge.target)}, ${edge.direction === 'directed' ? '방향 있음' : '방향 없음'}, ${edge.sourceType === 'inferred' ? '추론 관계' : '추출 관계'}`,
  }))
}

export function relationHandles(source?: Point, target?: Point) {
  if (!source || !target) return { sourceHandle: 'source-bottom', targetHandle: 'target-top' }
  const dx = target.x - source.x
  const dy = target.y - source.y
  if (Math.abs(dx) > Math.abs(dy) * 1.5) {
    return {
      sourceHandle: dx > 0 ? 'source-right' : 'source-left',
      targetHandle: dx > 0 ? 'target-left' : 'target-right',
    }
  }
  return {
    sourceHandle: dy >= 0 ? 'source-bottom' : 'source-top',
    targetHandle: dy >= 0 ? 'target-top' : 'target-bottom',
  }
}
