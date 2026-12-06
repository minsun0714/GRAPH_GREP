'use client'
import { useEffect, useRef, useState } from 'react'
import type { Source } from '@/types/api'

export function useWikiSources(sources: Source[], onSource: (source: Source) => void) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const unique = [...new Map(sources.map((source) => [source.sessionId, source])).values()]
  useEffect(() => {
    if (!open) return
    panelRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
    function handleOutside(event: PointerEvent) {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target))
        setOpen(false)
    }
    document.addEventListener('pointerdown', handleOutside)
    return () => document.removeEventListener('pointerdown', handleOutside)
  }, [open])
  function handleSelect(source: Source) {
    setOpen(false)
    triggerRef.current?.focus({ preventScroll: true })
    onSource(source)
  }
  function handleToggle() {
    if (unique.length === 1) handleSelect(unique[0])
    else setOpen((current) => !current)
  }
  function handleClose() {
    setOpen(false)
    triggerRef.current?.focus({ preventScroll: true })
  }
  return {
    triggerRef,
    panelRef,
    containerRef,
    unique,
    open,
    setOpen,
    handleSelect,
    handleToggle,
    handleClose,
  }
}
