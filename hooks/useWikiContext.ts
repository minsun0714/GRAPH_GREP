'use client'
import { useWikiLibraryContext } from './useWikiLibrary'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter, usePathname, useSearchParams } from 'next/navigation'
export function useWikiContext() {
  const client = useQueryClient()
  const { storageScope } = useWikiLibraryContext()
  const router = useRouter()
  const pathname = usePathname()
  const search = useSearchParams()
  function handleChooseSource(sessionId: string) {
    const conceptId = decodeURIComponent(pathname.slice('/wiki/'.length))
    client.removeQueries({ queryKey: ['wiki-reading', `${conceptId}:${sessionId}`] })
    try {
      if (storageScope) localStorage.removeItem(`${storageScope}:reading:${conceptId}:${sessionId}`)
    } catch {
      /* Optional reading state. */
    }
    requestAnimationFrame(() =>
      window.dispatchEvent(
        new CustomEvent('wiki-jump-target', { detail: `${conceptId}:${sessionId}` })
      )
    )
    const next = new URLSearchParams(search)
    if (sessionId) next.set('sessionId', sessionId)
    else next.delete('sessionId')
    next.delete('sourceSessionId')
    next.delete('messageId')
    router.replace(`${pathname}?${next}`, { scroll: false })
  }
  return { handleChooseSource }
}
