'use client'
import { useEffect, useRef } from 'react'
import { ReactFlow, Handle, Position, type NodeProps } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import './graph.css'
import type { Graph } from '@/hooks/graph/contracts'
import type { LayoutBounds } from '@/hooks/graph/clusterLayout'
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
      <ConceptNode
        concept={data.concept}
        selected={Boolean(selected)}
        checked={data.checked}
        onToggle={data.onToggle}
        selectionDisabled={data.selectionDisabled}
        disabledReason={data.disabledReason}
      />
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
  layoutBounds?: LayoutBounds
  selectedIds?: string[]
  onToggle?: (id: string) => void
  disabledReasons?: Record<string, string>
  selectionDisabled?: boolean
  selectedId: string | null
  onSelect: (id: string) => void
  initialView?: GraphView
  onViewChange: (view: GraphView) => void
}
/** Canvas, node mapping and exploration are reusable by the future global graph. */
export default function KnowledgeGraph({
  graph,
  layoutBounds,
  selectedId,
  selectedIds,
  onToggle,
  selectionDisabled,
  disabledReasons,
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
  } = useGraphPresentation(graph, initialView, layoutBounds)
  const canvasRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !instance) return
    let previous: { width: number; height: number } | undefined
    let frame = 0
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (!width || !height) return
      if (
        previous &&
        (Math.abs(width - previous.width) / previous.width > 0.25 ||
          Math.abs(height - previous.height) / previous.height > 0.4)
      ) {
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(() => {
          void instance.fitView({ padding: 40, maxZoom: 1 })
        })
      }
      previous = { width, height }
    })
    observer.observe(canvas)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [instance])
  const nodes = layoutNodes.map((node) => ({
    ...node,
    selected: node.id === selectedId,
    data: {
      ...node.data,
      checked: selectedIds?.includes(node.id),
      disabledReason: disabledReasons?.[node.id],
      onToggle,
      selectionDisabled,
    },
  }))
  const edges = createFlowEdges(graph, positions)
  return (
    <div
      ref={canvasRef}
      className="gg-graph gg-session-canvas relative flex min-h-36 flex-1 flex-col"
      data-testid="knowledge-graph"
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        const target = event.target as HTMLElement
        if (!target.classList.contains('react-flow__node')) return
        const id = target.getAttribute('data-id')
        if (id) {
          event.preventDefault()
          onSelect(id)
        }
      }}
    >
      <ReactFlow<ConceptFlowNode, RelationFlowEdge>
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        onInit={handleInit}
        fitView={!initialView?.viewport}
        fitViewOptions={{ padding: 40, maxZoom: 1 }}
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
      <div className="pointer-events-none absolute right-3 bottom-3 left-3 flex items-end justify-between gap-2">
        <span className="pointer-events-none text-xs text-white/50 select-none">
          점선은 추론한 관계
        </span>
        <div className="pointer-events-auto">
          <GraphNavigation
            disabled={!instance}
            onZoomIn={() => {
              void instance?.zoomIn()
            }}
            onZoomOut={() => {
              void instance?.zoomOut()
            }}
            onFit={() => {
              void instance?.fitView({ padding: 40, maxZoom: 1 })
            }}
          />
        </div>
      </div>
    </div>
  )
}
