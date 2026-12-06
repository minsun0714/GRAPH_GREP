'use client'
import { useSearchParams } from 'next/navigation'
import { useWikiNavigation } from '@/hooks/useWikiNavigation'
import { wikiApiAdapter } from '@/hooks/wiki/apiAdapter'
import WikiList from './WikiList'
export default function WikiIndex() {
  const navigation = useWikiNavigation()
  const q = useSearchParams().get('q') ?? ''
  return (
    <main id="wiki-page" tabIndex={-1} className="flex min-h-0 flex-1 flex-col">
      <WikiList
        key={q}
        adapter={wikiApiAdapter}
        visible
        onOpen={navigation.handleOpen}
        onClose={navigation.handleClose}
        standalone
      />
    </main>
  )
}
