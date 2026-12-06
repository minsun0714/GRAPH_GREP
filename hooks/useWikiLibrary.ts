'use client'
import { createContext, useContext, useEffect, useState, useRef } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import type { WikiSelection } from './wiki/contracts'
import { safeWorkspacePath, wikiHref } from './wiki/navigation'

export const WikiLibraryContext = createContext<{
  storageScope: string
  selectedId: string
  onShowList?: () => void
}>({ storageScope: '', selectedId: '' })
export const useWikiLibraryContext = () => useContext(WikiLibraryContext)
export function useWikiLibrary(userId: string) {
  const pathname = usePathname()
  const search = useSearchParams()
  const router = useRouter()
  const [listOpen, setListOpen] = useState(false)
  const listRef = useRef<HTMLElement>(null)
  const readerRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (listOpen) listRef.current?.querySelector<HTMLInputElement>('input[type="search"]')?.focus()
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
  const storageScope = `wiki-library:${userId}`
  useEffect(() => {
    if (selectedId) {
      const next = new URLSearchParams()
      if (search.get('sessionId')) next.set('sessionId', search.get('sessionId')!)
      if (q) next.set('q', q)
      if (tag) next.set('tag', tag)
      try {
        localStorage.setItem(`${storageScope}:last`, `${pathname}${next.size ? `?${next}` : ''}`)
      } catch {
        /* Storage can be unavailable. */
      }
    } else if (!q && !tag) {
      try {
        const saved = safeWorkspacePath(localStorage.getItem(`${storageScope}:last`))
        if (saved?.startsWith('/wiki/')) router.replace(saved, { scroll: false })
      } catch {
        /* The unselected library remains usable. */
      }
    }
  }, [pathname, selectedId, q, tag, search, storageScope, router])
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
