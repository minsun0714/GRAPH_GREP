'use client'
import { useEffect, useRef, type RefObject } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import type { Source } from '@/types/api'
export function useWikiSourceNavigation(
  visit: number,
  readerRef: RefObject<HTMLDivElement | null>,
  sources: Source[] = []
) {
  const router = useRouter()
  const pathname = usePathname()
  const search = useSearchParams()
  const sessionId = search.get('sourceSessionId')
  const messageId = search.get('messageId')
  const source = sessionId
    ? (sources.find((item) => item.sessionId === sessionId && item.messageId === messageId) ?? {
        sessionId,
        messageId,
        sessionTitle: '원본 대화',
      })
    : null
  const origin = useRef<{ top: number; trigger: HTMLElement | null }>({ top: 0, trigger: null })
  const previous = useRef(sessionId)
  useEffect(() => {
    if (previous.current && !sessionId) {
      const frame = requestAnimationFrame(() => {
        if (readerRef.current) readerRef.current.scrollTop = origin.current.top
        if (origin.current.trigger?.isConnected)
          origin.current.trigger.focus({ preventScroll: true })
      })
      previous.current = sessionId
      return () => cancelAnimationFrame(frame)
    }
    previous.current = sessionId
  }, [sessionId, readerRef, visit])
  function handleSource(nextSource: Source) {
    origin.current = {
      top: readerRef.current?.scrollTop ?? 0,
      trigger: document.activeElement instanceof HTMLElement ? document.activeElement : null,
    }
    const query = new URLSearchParams(search)
    query.set('sourceSessionId', nextSource.sessionId)
    if (nextSource.messageId) query.set('messageId', nextSource.messageId)
    else query.delete('messageId')
    router.push(`${pathname}?${query}`, { scroll: false })
  }
  function handleBack() {
    const query = new URLSearchParams(search)
    query.delete('sourceSessionId')
    query.delete('messageId')
    // Replace is safe for direct preview links; browser Back also restores the reader.
    router.replace(`${pathname}?${query}`, { scroll: false })
  }
  return { source, handleSource, handleBack }
}
