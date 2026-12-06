'use client'
import { useEffect, useRef, useState } from 'react'
import type { NodeChangeset, ReactFlowInstance } from '@xyflow/react'
import type { Graph } from './graph/contracts'
import type { ConceptFlowNode, RelationFlowEdge } from './graph/flowTypes'
import { clusterLayout, type LayoutBounds } from './graph/clusterLayout'
import { placeNodes, type GraphView } from './graph/layout'

function reconcile(
  source: Graph,
  previous: ConceptFlowNode[],
  view?: GraphView,
  bounds?: LayoutBounds
): ConceptFlowNode[] {
  const previousById = new Map(previous.map((node) => [node.id, node]))
  const known = {
    ...view?.positions,
    ...Object.fromEntries(previous.map((node) => [node.id, node.position])),
  }
  const positions = bounds
    ? clusterLayout(source.nodes, source.edges, known, bounds)
    : placeNodes(source.nodes, known, source.edges)
  return source.nodes.map((concept) => ({
    ...previousById.get(concept.id),
    id: concept.id,
    type: 'concept',
    data: { concept },
    position: positions[concept.id],
    ariaLabel: `${concept.name}, 개념 선택`,
  }))
}
export function useGraphPresentation(
  source: Graph,
  initialView?: GraphView,
  bounds?: LayoutBounds
) {
  const [state, setState] = useState(() => ({
    source,
    nodes: reconcile(source, [], initialView, bounds),
  }))
  const [instance, setInstance] = useState<ReactFlowInstance<
    ConceptFlowNode,
    RelationFlowEdge
  > | null>(null)
  const restoredView = useRef(initialView)
  useEffect(() => {
    restoredView.current = initialView
  }, [initialView])
  // Next's cached route Activity reconnects effects without recreating ReactFlow's
  // defaultViewport state. Restore the saved camera after its pan/zoom reconnects.
  useEffect(() => {
    const viewport = restoredView.current?.viewport
    if (!instance || !viewport) return
    const frame = requestAnimationFrame(() => {
      void instance.setViewport(viewport)
    })
    return () => cancelAnimationFrame(frame)
  }, [instance])
  let nodes = state.nodes
  if (state.source !== source) {
    nodes = reconcile(source, state.nodes, initialView, bounds)
    setState({ source, nodes })
  }
  const handleChanges = (changes: NodeChangeset<ConceptFlowNode>) =>
    setState((current) => ({ ...current, nodes: changes.applyTo(current.nodes) }))
  const positions = Object.fromEntries(nodes.map((node) => [node.id, node.position]))
  return { nodes, positions, handleChanges, instance, handleInit: setInstance }
}
