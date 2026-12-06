import type { Edge, Node } from '@xyflow/react'
import type { GraphNode } from './contracts'
export type ConceptFlowNode = Node<
  {
    concept: GraphNode
    disabledReason?: string
    checked?: boolean
    selectionDisabled?: boolean
    onToggle?: (id: string) => void
  },
  'concept'
>
export type RelationFlowEdge = Edge<{ inferred: boolean }>
