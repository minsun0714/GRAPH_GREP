'use client'
import type { ConceptSelection } from './graph/contracts'
import { useWikiNavigation } from './useWikiNavigation'
export function useGlobalWikiNavigation() {
  const navigation = useWikiNavigation()
  function handleOpenWiki(selection: ConceptSelection) {
    navigation.handleOpen(selection)
  }
  return { handleOpenWiki }
}
