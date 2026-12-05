import type { Edge, Node } from '@xyflow/react'
import type { GraphNode } from './contracts'
export type ConceptFlowNode = Node<{ concept: GraphNode }, 'concept'>
export type RelationFlowEdge = Edge<{ inferred: boolean }>
