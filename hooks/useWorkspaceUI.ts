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
  const mobileToggleRef = useRef<HTMLButtonElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)
  function handleToggle() {
    if (window.matchMedia('(min-width: 768px)').matches) setExpanded((value) => !value)
    else setMobileOpen((value) => !value)
  }
  function handleClose() {
    setMobileOpen(false)
    requestAnimationFrame(() => mobileToggleRef.current?.focus())
  }
  useEffect(() => {
    if (!mobileOpen) return
    const sidebar = sidebarRef.current
    sidebar?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
    function handleKey(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        (event.target instanceof Element && event.target.closest('dialog[open], [role="menu"]'))
      )
        return
      if (event.key === 'Escape') {
        setMobileOpen(false)
        requestAnimationFrame(() => mobileToggleRef.current?.focus())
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
    mobileToggleRef,
    handleToggle,
    handleClose,
    handleNavigate: () => setMobileOpen(false),
  }
}
