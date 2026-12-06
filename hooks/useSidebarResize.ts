'use client'
import { useSyncExternalStore, type KeyboardEvent, type PointerEvent } from 'react'
const MIN_WIDTH = 224
const MAX_WIDTH = 420
const DEFAULT_WIDTH = 288
const WIDTH_EVENT = 'sidebar-width-change'
const fallbackWidths = new Map<string, number>()
function subscribe(callback: () => void) {
  window.addEventListener('storage', callback)
  window.addEventListener(WIDTH_EVENT, callback)
  return () => {
    window.removeEventListener('storage', callback)
    window.removeEventListener(WIDTH_EVENT, callback)
  }
}
function readWidth(key: string) {
  const fallback = fallbackWidths.get(key)
  if (fallback !== undefined) return fallback
  try {
    const stored = localStorage.getItem(key)
    if (stored !== null) {
      const value = Number(stored)
      if (Number.isFinite(value) && value >= MIN_WIDTH && value <= MAX_WIDTH) return value
    }
  } catch {
    // Private browsing or blocked storage: retain this tab's preference in memory.
  }
  return fallbackWidths.get(key) ?? DEFAULT_WIDTH
}
export function useSidebarResize(userId: string) {
  const key = `sidebar-width:${userId}`
  const width = useSyncExternalStore(
    subscribe,
    () => readWidth(key),
    () => DEFAULT_WIDTH
  )
  function update(value: number) {
    const next = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, value))
    try {
      localStorage.setItem(key, String(next))
      fallbackWidths.delete(key)
    } catch {
      fallbackWidths.set(key, next)
      // Resizing remains usable when persistence is unavailable.
    }
    window.dispatchEvent(new Event(WIDTH_EVENT))
  }
  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const left = event.currentTarget.parentElement?.getBoundingClientRect().left ?? 0
    update(event.clientX - left)
  }
  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId)
  }
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    if (event.key === 'Home') update(MIN_WIDTH)
    else if (event.key === 'End') update(MAX_WIDTH)
    else update(width + (event.key === 'ArrowRight' ? 16 : -16))
  }
  return {
    width,
    minWidth: MIN_WIDTH,
    maxWidth: MAX_WIDTH,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handleKeyDown,
  }
}
