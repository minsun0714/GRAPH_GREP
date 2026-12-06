'use client'
import { useEffect, useRef } from 'react'
import { useSearchParams } from 'next/navigation'
import { z } from 'zod'
import { readStored, writeStored } from './chat/storage'
import { useWikiLibraryContext } from './useWikiLibrary'
import { useQueryClient } from '@tanstack/react-query'
type ReadingPosition = {
  revision: string | undefined
  section: string | null | undefined
  top: number
}
export function useWikiAnchor(
  key: string | null | undefined,
  revision: string | undefined,
  visible: boolean,
  visit = 0,
  positionKey?: string
) {
  const client = useQueryClient()
  const { storageScope } = useWikiLibraryContext()
  const search = useSearchParams()
  const from = search.get('from') ?? ''
  const targeted =
    Boolean(search.get('sessionId')) || from.startsWith('/chat') || from.startsWith('/graph')
  const restoreStored = !from.startsWith('/chat') && !from.startsWith('/graph')
  const containerRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!visible) return
    const container = containerRef.current
    const cacheKey = ['wiki-reading', positionKey ?? '']
    const storageKey = `${storageScope}:reading:${positionKey ?? ''}`
    const persisted =
      storageScope && restoreStored
        ? readStored(
            storageKey,
            z.object({
              revision: z.string(),
              section: z.string().nullable().optional(),
              top: z.number().min(0),
            })
          )
        : null
    const stored = positionKey
      ? (client.getQueryData<ReadingPosition>(cacheKey) ?? persisted)
      : undefined
    let highlightTimer: ReturnType<typeof setTimeout> | undefined
    let highlighted: HTMLElement | undefined
    function highlight(target: HTMLElement) {
      if (highlightTimer) clearTimeout(highlightTimer)
      highlighted?.removeAttribute('data-arrival')
      highlighted = target
      target.setAttribute('data-arrival', 'true')
      highlightTimer = setTimeout(() => target.removeAttribute('data-arrival'), 1800)
    }
    const frame = requestAnimationFrame(() => {
      const target = Array.from(
        container?.querySelectorAll<HTMLElement>('[data-section-key]') ?? []
      ).find((element) => element.dataset.sectionKey === key)
      if (container && stored && stored.revision === revision && stored.section === key) {
        container.scrollTop = stored.top
        container.focus({ preventScroll: true })
      } else if (targeted && target && container) {
        container.scrollTop = target.offsetTop - container.offsetTop - 20
        target.focus({ preventScroll: true })
        highlight(target)
      } else container?.focus({ preventScroll: true })
    })
    function remember() {
      if (positionKey && container && revision) {
        const position = { revision, section: key, top: container.scrollTop }
        client.setQueryData(cacheKey, position)
      }
    }
    container?.addEventListener('scroll', remember, { passive: true })
    const persist = () => {
      const position = client.getQueryData<ReadingPosition>(cacheKey)
      if (storageScope && position) writeStored(storageKey, position)
    }
    window.addEventListener('pagehide', persist)
    const handleJump = (event: Event) => {
      if (!(event instanceof CustomEvent) || event.detail !== positionKey || !container) return
      const target = Array.from(container.querySelectorAll<HTMLElement>('[data-section-key]')).find(
        (element) => element.dataset.sectionKey === key
      )
      if (target) {
        container.scrollTop = target.offsetTop - container.offsetTop - 20
        target.focus({ preventScroll: true })
        highlight(target)
      }
    }
    window.addEventListener('wiki-jump-target', handleJump)

    return () => {
      cancelAnimationFrame(frame)
      if (highlightTimer) clearTimeout(highlightTimer)
      highlighted?.removeAttribute('data-arrival')
      window.removeEventListener('pagehide', persist)
      window.removeEventListener('wiki-jump-target', handleJump)
      container?.removeEventListener('scroll', remember)
      const position = client.getQueryData<ReadingPosition>(cacheKey)
      if (storageScope && position) writeStored(storageKey, position)
    }
  }, [key, revision, visible, visit, client, positionKey, storageScope, restoreStored, targeted])
  return containerRef
}
