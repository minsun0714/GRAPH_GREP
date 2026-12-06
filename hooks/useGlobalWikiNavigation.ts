'use client'
import type { ConceptSelection } from './graph/contracts'
import { useWikiNavigation } from './useWikiNavigation'
export function useGlobalWikiNavigation() {
  const navigation = useWikiNavigation()
  function handleOpenWiki(selection: ConceptSelection) {
    if (selection.wikiTarget || selection.sessionId) navigation.handleOpen(selection)
  }
  return { handleOpenWiki }
}
