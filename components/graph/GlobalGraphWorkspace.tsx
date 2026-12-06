'use client'
import { useGlobalWikiNavigation } from '@/hooks/useGlobalWikiNavigation'
import GlobalGraph from './GlobalGraph'

export default function GlobalGraphWorkspace() {
  const { handleOpenWiki } = useGlobalWikiNavigation()
  return <GlobalGraph onOpenWiki={handleOpenWiki} />
}
