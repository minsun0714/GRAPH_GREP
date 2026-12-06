'use client'
import { useSearchParams } from 'next/navigation'
import { useWikiNavigation } from '@/hooks/useWikiNavigation'
import { wikiApiAdapter } from '@/hooks/wiki/apiAdapter'
import WikiReader from './WikiReader'
type WikiDocumentProps = { conceptId: string }
export default function WikiDocument({ conceptId }: WikiDocumentProps) {
  const search = useSearchParams()
  const navigation = useWikiNavigation()
  const sessionId = search.get('sessionId') || undefined
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <WikiReader
        key={`${conceptId}:${sessionId ?? ''}`}
        selection={{ conceptId, sessionId }}
        adapter={wikiApiAdapter}
        visible
        visit={0}
        recoveryPath={navigation.current}
      />
    </div>
  )
}
