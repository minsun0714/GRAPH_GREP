import type { ReactNode } from 'react'
import type { Edge, Node } from '@xyflow/react'
import type { GraphNode } from './contracts'
export type ConceptFlowNode = Node<
  {
    concept: GraphNode
    disabledReason?: string
    detail?: ReactNode
    checked?: boolean
    selectionDisabled?: boolean
    onToggle?: (id: string) => void
  },
  'concept'
>
export type RelationFlowEdge = Edge<{ inferred: boolean }>
