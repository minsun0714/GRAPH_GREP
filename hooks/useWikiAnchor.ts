'use client'
import { useEffect, useRef } from 'react'
export function useWikiAnchor(
  key: string | null | undefined,
  revision: string | undefined,
  visible: boolean,
  visit = 0
) {
  const containerRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!visible) return
    const frame = requestAnimationFrame(() => {
      const container = containerRef.current
      const target = Array.from(
        container?.querySelectorAll<HTMLElement>('[data-section-key]') ?? []
      ).find((element) => element.dataset.sectionKey === key)
      if (target && container) {
        container.scrollTop = target.offsetTop - container.offsetTop - 20
        target.focus({ preventScroll: true })
      } else container?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [key, revision, visible, visit])
  return containerRef
}
