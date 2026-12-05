'use client'
import { useState } from 'react'
import type { ConceptSelection, Graph } from './graph/contracts'
export function useGraphSelection(
  graph: Graph | null,
  sessionId: string,
  onOpenWiki?: (selection: ConceptSelection) => void
) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = graph?.nodes.find((node) => node.id === selectedId)
  function handleSelect(id: string) {
    setSelectedId(id)
    const node = graph?.nodes.find((item) => item.id === id)
    if (node) onOpenWiki?.({ conceptId: id, sessionId, wikiTarget: node.wikiTarget })
  }
  return { selected, handleSelect, handleClose: () => setSelectedId(null) }
}
