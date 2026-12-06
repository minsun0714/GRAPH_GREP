'use client'
import { useEffect, useRef } from 'react'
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
  const containerRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!visible) return
    const container = containerRef.current
    const cacheKey = ['wiki-reading', positionKey ?? '']
    const stored = positionKey ? client.getQueryData<ReadingPosition>(cacheKey) : undefined
    const frame = requestAnimationFrame(() => {
      const target = Array.from(
        container?.querySelectorAll<HTMLElement>('[data-section-key]') ?? []
      ).find((element) => element.dataset.sectionKey === key)
      if (container && stored && stored.revision === revision && stored.section === key) {
        container.scrollTop = stored.top
        container.focus({ preventScroll: true })
      } else if (target && container) {
        container.scrollTop = target.offsetTop - container.offsetTop - 20
        target.focus({ preventScroll: true })
      } else container?.focus({ preventScroll: true })
    })
    function remember() {
      if (positionKey && container && revision)
        client.setQueryData(cacheKey, { revision, section: key, top: container.scrollTop })
    }
    container?.addEventListener('scroll', remember, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      container?.removeEventListener('scroll', remember)
    }
  }, [key, revision, visible, visit, client, positionKey])
  return containerRef
}
