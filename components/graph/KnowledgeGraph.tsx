'use client'
import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { ReactFlow, Handle, Position, NodeChangeset, type NodeProps } from '@xyflow/react'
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
      {data.detail || (
        <ConceptNode
          concept={data.concept}
          selected={Boolean(selected)}
          checked={data.checked}
          onToggle={data.onToggle}
          selectionDisabled={data.selectionDisabled}
          disabledReason={data.disabledReason}
        />
      )}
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
// Display spacing also applies to restored graphs; persist positions in their original units.
const NODE_SPACING = 1.6
const NODE_TYPES = { concept: ConceptRenderer }
type KnowledgeGraphProps = {
  graph: Graph
  showControls?: boolean
  layoutBounds?: LayoutBounds
  selectedIds?: string[]
  onToggle?: (id: string) => void
  disabledReasons?: Record<string, string>
  selectionDisabled?: boolean
  detail?: ReactNode
  selectedId: string | null
  onSelect: (id: string) => void
  initialView?: GraphView
  onViewChange: (view: GraphView) => void
}
/** Canvas, node mapping and exploration are reusable by the future global graph. */
export default function KnowledgeGraph({
  graph,
  showControls = true,
  layoutBounds,
  selectedId,
  detail,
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
  // Selection for saving remains independent of exploring one concept.
  const focusedId =
    !onToggle && graph.nodes.some((node) => node.id === selectedId) ? selectedId : null
  const neighbors = new Set<string>()
  if (focusedId) {
    neighbors.add(focusedId)
    const visibleIds = new Set(graph.nodes.map((node) => node.id))
    for (const edge of graph.edges) {
      if (!visibleIds.has(edge.source) || !visibleIds.has(edge.target)) continue
      if (edge.source === focusedId) neighbors.add(edge.target)
      if (edge.target === focusedId) neighbors.add(edge.source)
    }
  }
  const [collapsedHeights, setCollapsedHeights] = useState<Record<string, number>>({})
  const nextHeights = { ...collapsedHeights }
  let heightChanged = false
  for (const node of layoutNodes) {
    if (
      node.measured?.width === 160 &&
      node.measured.height &&
      nextHeights[node.id] !== node.measured.height
    ) {
      nextHeights[node.id] = node.measured.height
      heightChanged = true
    }
  }
  if (heightChanged) setCollapsedHeights(nextHeights)
  const expandedId = detail ? focusedId : null
  // Keep text readable at overview zoom; only move the camera when the card would be clipped.
  useEffect(() => {
    if (!expandedId || !instance) return
    const node = layoutNodes.find((item) => item.id === expandedId)
    if (node?.measured?.width !== 280) return
    const root = canvasRef.current
    const element = root?.querySelector<HTMLElement>(`[data-id="${CSS.escape(expandedId)}"]`)
    if (!root || !element) return
    const bounds = root.getBoundingClientRect()
    const box = element.getBoundingClientRect()
    const viewport = instance.getViewport()
    const zoom = Math.max(viewport.zoom, Math.min(0.85, (bounds.width - 32) / 280))
    const scale = zoom / viewport.zoom
    const left = (box.left - bounds.left - viewport.x) * scale + viewport.x
    const top = (box.top - bounds.top - viewport.y) * scale + viewport.y
    const dx = left < 16 ? 16 - left : Math.min(0, bounds.width - 16 - left - box.width * scale)
    const dy = top < 72 ? 72 - top : Math.min(0, bounds.height - 72 - top - box.height * scale)
    if (zoom !== viewport.zoom || Math.abs(dx) > 1 || Math.abs(dy) > 1)
      void instance.setViewport({ x: viewport.x + dx, y: viewport.y + dy, zoom })
  }, [expandedId, instance, layoutNodes])
  const offset = (id: string) => ({ x: 80, y: (nextHeights[id] ?? 56) / 2 })
  const storedPosition = (id: string, position: { x: number; y: number }) => ({
    x: (position.x - (id === expandedId ? offset(id).x : 0)) / NODE_SPACING,
    y: (position.y - (id === expandedId ? offset(id).y : 0)) / NODE_SPACING,
  })
  const nodes = layoutNodes.map((node) => ({
    ...node,
    selected: node.id === selectedId,
    origin: (node.id === expandedId ? [0.5, 0.5] : [0, 0]) as [number, number],
    position:
      node.id === expandedId
        ? {
            x: node.position.x * NODE_SPACING + offset(node.id).x,
            y: node.position.y * NODE_SPACING + offset(node.id).y,
          }
        : { x: node.position.x * NODE_SPACING, y: node.position.y * NODE_SPACING },
    zIndex: node.id === expandedId ? 10 : 0,
    className: focusedId
      ? neighbors.has(node.id)
        ? 'gg-node-related'
        : 'gg-node-muted'
      : undefined,
    data: {
      ...node.data,
      detail: node.id === focusedId ? detail : undefined,
      checked: selectedIds?.includes(node.id),
      disabledReason: disabledReasons?.[node.id],
      onToggle,
      selectionDisabled,
    },
  }))
  const displayPositions = Object.fromEntries(
    Object.entries(positions).map(([id, p]) => [
      id,
      { x: p.x * NODE_SPACING, y: p.y * NODE_SPACING },
    ])
  )
  const edges = createFlowEdges(graph, displayPositions, focusedId)
  return (
    <div
      ref={canvasRef}
      className="gg-graph gg-session-canvas relative flex min-h-36 flex-1 flex-col"
      data-testid="knowledge-graph"
      onKeyDownCapture={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        const target = event.target as HTMLElement
        if (!target.classList.contains('react-flow__node')) return
        const id = target.getAttribute('data-id')
        if (id) {
          event.preventDefault()
          event.stopPropagation()
          onSelect(id)
        }
      }}
    >
      <span className="sr-only" role="status" aria-live="polite">
        {focusedId
          ? `${graph.nodes.find((node) => node.id === focusedId)?.name}: 직접 연결된 개념 ${neighbors.size - 1}개. 빈 공간이나 Escape로 전체 보기를 복원하세요.`
          : ''}
      </span>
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
          const normalized = new NodeChangeset<ConceptFlowNode>(
            Array.from(changes, (change) =>
              change.type === 'position' && change.position
                ? { ...change, position: storedPosition(change.id, change.position) }
                : change
            )
          )
          handleChanges(normalized)
          const nextPositions = { ...positions }
          let moved = false
          for (const change of normalized) {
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
            positions: { ...positions, [node.id]: storedPosition(node.id, node.position) },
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
        {showControls && (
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
        )}
      </div>
    </div>
  )
}
