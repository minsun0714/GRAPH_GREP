'use client'
import { useState } from 'react'
import type { NodeChangeset, ReactFlowInstance } from '@xyflow/react'
import type { GraphNode } from './graph/contracts'
import type { ConceptFlowNode, RelationFlowEdge } from './graph/flowTypes'
import { placeNodes, type GraphView } from './graph/layout'

function reconcile(
  source: GraphNode[],
  previous: ConceptFlowNode[],
  view?: GraphView
): ConceptFlowNode[] {
  const previousById = new Map(previous.map((node) => [node.id, node]))
  const positions = placeNodes(source, {
    ...view?.positions,
    ...Object.fromEntries(previous.map((node) => [node.id, node.position])),
  })
  return source.map((concept) => ({
    ...previousById.get(concept.id),
    id: concept.id,
    type: 'concept',
    data: { concept },
    position: positions[concept.id],
    ariaLabel: `${concept.name}, 개념 선택`,
  }))
}
export function useGraphPresentation(source: GraphNode[], initialView?: GraphView) {
  const [state, setState] = useState(() => ({ source, nodes: reconcile(source, [], initialView) }))
  const [instance, setInstance] = useState<ReactFlowInstance<
    ConceptFlowNode,
    RelationFlowEdge
  > | null>(null)
  let nodes = state.nodes
  if (state.source !== source) {
    nodes = reconcile(source, state.nodes)
    setState({ source, nodes })
  }
  const handleChanges = (changes: NodeChangeset<ConceptFlowNode>) =>
    setState((current) => ({ ...current, nodes: changes.applyTo(current.nodes) }))
  const positions = Object.fromEntries(nodes.map((node) => [node.id, node.position]))
  return { nodes, positions, handleChanges, instance, handleInit: setInstance }
}
