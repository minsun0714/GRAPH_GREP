'use client'
import { useRef, useState, type RefObject } from 'react'
import type { Source } from '@/types/api'
export function useWikiSourceNavigation(
  visit: number,
  readerRef: RefObject<HTMLDivElement | null>
) {
  const [state, setState] = useState<{ source: Source | null; visit: number }>({
    source: null,
    visit,
  })
  const origin = useRef<{ top: number; trigger: HTMLElement | null }>({ top: 0, trigger: null })
  function handleSource(source: Source) {
    origin.current = {
      top: readerRef.current?.scrollTop ?? 0,
      trigger: document.activeElement instanceof HTMLElement ? document.activeElement : null,
    }
    setState({ source, visit })
  }
  function handleBack() {
    setState({ source: null, visit })
    requestAnimationFrame(() => {
      if (readerRef.current) readerRef.current.scrollTop = origin.current.top
      if (origin.current.trigger?.isConnected) origin.current.trigger.focus({ preventScroll: true })
    })
  }
  return { source: state.visit === visit ? state.source : null, handleSource, handleBack }
}
