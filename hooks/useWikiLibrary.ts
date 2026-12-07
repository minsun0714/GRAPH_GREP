'use client'
import { createContext, useContext, useEffect, useRef } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import type { WikiSelection } from './wiki/contracts'
import { safeWorkspacePath, wikiHref } from './wiki/navigation'

export const WikiLibraryContext = createContext<{
  storageScope: string
  selectedId: string
  onShowList?: () => void
  forgetConcept?: (conceptId: string) => void
}>({ storageScope: '', selectedId: '' })
export const useWikiLibraryContext = () => useContext(WikiLibraryContext)
export function useWikiLibrary(
  userId: string,
  listOpen: boolean,
  setListOpen: (open: boolean) => void
) {
  const pathname = usePathname()
  const search = useSearchParams()
  const router = useRouter()
  const forgotten = useRef(new Set<string>())
  const listRef = useRef<HTMLElement>(null)
  const readerRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (listOpen) listRef.current?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
  }, [listOpen])
  function handleHideList() {
    setListOpen(false)
    requestAnimationFrame(() =>
      readerRef.current
        ?.querySelector<HTMLElement>('[aria-label="위키 본문"]')
        ?.focus({ preventScroll: true })
    )
  }
  const selectedId = pathname.startsWith('/wiki/') ? decodeURIComponent(pathname.slice(6)) : ''
  const q = search.get('q') ?? ''
  const tag = search.get('tag') ?? ''
  const sessionId = search.get('sessionId') ?? ''
  const storageScope = `wiki-library:${userId}`
  useEffect(() => {
    if (selectedId && !forgotten.current.has(selectedId)) {
      const next = new URLSearchParams()
      if (sessionId) next.set('sessionId', sessionId)
      if (q) next.set('q', q)
      if (tag) next.set('tag', tag)
      try {
        localStorage.setItem(`${storageScope}:last`, `${pathname}${next.size ? `?${next}` : ''}`)
      } catch {
        /* Storage can be unavailable. */
      }
    } else if (!selectedId && !q && !tag) {
      try {
        const saved = safeWorkspacePath(localStorage.getItem(`${storageScope}:last`))
        if (saved?.startsWith('/wiki/')) router.replace(saved, { scroll: false })
      } catch {
        /* The unselected library remains usable. */
      }
    }
  }, [pathname, selectedId, q, tag, sessionId, storageScope, router])
  function forgetConcept(conceptId: string) {
    forgotten.current.add(conceptId)
    try {
      localStorage.removeItem(`${storageScope}:last`)
    } catch {
      /* Resume storage is optional. */
    }
  }
  function handleOpen(selection: WikiSelection) {
    handleHideList()
    const filters = new URLSearchParams()
    if (q) filters.set('q', q)
    if (tag) filters.set('tag', tag)
    const url = new URL(
      wikiHref(selection, `/wiki${filters.size ? `?${filters}` : ''}`),
      'https://workspace.invalid'
    )
    if (q) url.searchParams.set('q', q)
    if (tag) url.searchParams.set('tag', tag)
    router.push(`${url.pathname}${url.search}`, { scroll: false })
  }
  return {
    selectedId,
    forgetConcept,
    listRef,
    readerRef,
    q,
    storageScope,
    listOpen,
    handleOpen,
    handleShowList: () => setListOpen(true),
    handleHideList,
  }
}
