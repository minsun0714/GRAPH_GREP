'use client'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

function subscribeViewport(callback: () => void) {
  const media = window.matchMedia('(min-width: 768px)')
  media.addEventListener('change', callback)
  return () => media.removeEventListener('change', callback)
}
export function useWorkspaceUI() {
  const desktop = useSyncExternalStore(
    subscribeViewport,
    () => window.matchMedia('(min-width: 768px)').matches,
    () => true
  )
  const [expanded, setExpanded] = useState(true)
  const [mobileOpen, setMobileOpen] = useState(false)
  const sidebarRef = useRef<HTMLElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)
  function handleToggle() {
    if (window.matchMedia('(min-width: 768px)').matches) setExpanded((value) => !value)
    else setMobileOpen((value) => !value)
  }
  function handleClose() {
    setMobileOpen(false)
    requestAnimationFrame(() => toggleRef.current?.focus())
  }
  useEffect(() => {
    if (!mobileOpen) return
    const sidebar = sidebarRef.current
    sidebar?.querySelector<HTMLElement>('button, a')?.focus()
    function handleKey(event: KeyboardEvent) {
      if (event.target instanceof Element && event.target.closest('dialog[open]')) return
      if (event.key === 'Escape') {
        setMobileOpen(false)
        requestAnimationFrame(() => toggleRef.current?.focus())
      }
      if (event.key !== 'Tab' || !sidebar) return
      const focusable = [
        ...sidebar.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input'),
      ]
      const first = focusable[0],
        last = focusable.at(-1)
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      }
      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [mobileOpen])
  return {
    expanded,
    isExpanded: desktop ? expanded : mobileOpen,
    mobileOpen: mobileOpen && !desktop,
    sidebarRef,
    toggleRef,
    handleToggle,
    handleClose,
    handleNavigate: () => setMobileOpen(false),
  }
}
