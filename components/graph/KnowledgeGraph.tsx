'use client'
import { ReactFlow, Handle, Position, type NodeProps } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import './graph.css'
import type { Graph } from '@/hooks/graph/contracts'
import { type GraphView } from '@/hooks/graph/layout'
import { useGraphPresentation } from '@/hooks/useGraphPresentation'
import ConceptNode from './ConceptNode'
import GraphNavigation from './GraphNavigation'
import { createFlowEdges } from '@/hooks/graph/edges'

import type { ConceptFlowNode, RelationFlowEdge } from '@/hooks/graph/flowTypes'
function ConceptRenderer({ data, selected }: NodeProps<ConceptFlowNode>) {
  return (
    <>
      {[Position.Top, Position.Bottom, Position.Left, Position.Right].map((position) => (
        <Handle
          key={`target-${position}`}
          id={`target-${position}`}
          type="target"
          position={position}
        />
      ))}
      <ConceptNode concept={data.concept} selected={Boolean(selected)} />
      {[Position.Top, Position.Bottom, Position.Left, Position.Right].map((position) => (
        <Handle
          key={`source-${position}`}
          id={`source-${position}`}
          type="source"
          position={position}
        />
      ))}
    </>
  )
}
const NODE_TYPES = { concept: ConceptRenderer }
type KnowledgeGraphProps = {
  graph: Graph
  selectedId: string | null
  onSelect: (id: string) => void
  initialView?: GraphView
  onViewChange: (view: GraphView) => void
}
/** Canvas, node mapping and exploration are reusable by the future global graph. */
export default function KnowledgeGraph({
  graph,
  selectedId,
  onSelect,
  initialView,
  onViewChange,
}: KnowledgeGraphProps) {
  const {
    nodes: layoutNodes,
    positions,
    handleChanges,
    instance,
    handleInit,
  } = useGraphPresentation(graph, initialView)
  const nodes = layoutNodes.map((node) => ({ ...node, selected: node.id === selectedId }))
  const edges = createFlowEdges(graph, positions)
  return (
    <div className="flex min-h-36 flex-1 flex-col">
      <div className="order-last flex flex-wrap items-center justify-between gap-2 border-t border-[var(--gg-border)] px-5 py-2">
        <span className="text-xs text-[var(--gg-muted)]">점선은 추론한 관계</span>
        <GraphNavigation
          disabled={!instance}
          onZoomIn={() => {
            void instance?.zoomIn()
          }}
          onZoomOut={() => {
            void instance?.zoomOut()
          }}
          onFit={() => {
            void instance?.fitView({ padding: 32, maxZoom: 1 })
          }}
        />
      </div>
      <div
        className="gg-graph gg-session-canvas relative min-h-28 flex-1"
        data-testid="knowledge-graph"
      >
        <ReactFlow<ConceptFlowNode, RelationFlowEdge>
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          onInit={handleInit}
          fitView={!initialView?.viewport}
          fitViewOptions={{ padding: 32, maxZoom: 1 }}
          defaultViewport={initialView?.viewport}
          minZoom={0.2}
          maxZoom={2}
          nodesConnectable={false}
          edgesReconnectable={false}
          deleteKeyCode={null}
          onNodesChange={(changes) => {
            handleChanges(changes)
            const nextPositions = { ...positions }
            let moved = false
            for (const change of changes) {
              if (change.type === 'select' && change.selected && change.id !== selectedId)
                onSelect(change.id)
              if (change.type === 'position' && change.position) {
                nextPositions[change.id] = change.position
                moved = true
              }
            }
            if (moved) onViewChange({ positions: nextPositions, viewport: instance?.getViewport() })
          }}
          onNodeClick={(_event, node) => onSelect(node.id)}
          onNodeDragStop={(_event, node) =>
            onViewChange({
              positions: { ...positions, [node.id]: node.position },
              viewport: instance?.getViewport(),
            })
          }
          onMoveEnd={(_event, viewport) => onViewChange({ positions, viewport })}
          ariaLabelConfig={{
            'node.a11yDescription.default':
              'Enter 또는 Space로 개념을 선택하세요. 방향키로 노드를 이동할 수 있어요.',
            'edge.a11yDescription.default': '개념 사이의 관계예요.',
          }}
        />
      </div>
    </div>
  )
}
