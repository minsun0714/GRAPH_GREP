'use client'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'

export function useSessionMenu(onAction: (action: 'rename' | 'delete') => void) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState({ left: 0, top: 0 })
  function handleClose() {
    menuRef.current?.hidePopover()
  }
  function handlePosition() {
    const rect = triggerRef.current?.getBoundingClientRect()
    if (!rect) return
    setPosition({
      left: Math.max(8, Math.min(rect.right - 160, window.innerWidth - 168)),
      top: rect.bottom + 108 > window.innerHeight ? Math.max(8, rect.top - 108) : rect.bottom + 4,
    })
  }
  function handleOpen() {
    handlePosition()
    menuRef.current?.showPopover()
  }
  useEffect(() => {
    if (!open) return
    menuRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
    function dismiss(event: Event) {
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) return
      menuRef.current?.hidePopover()
    }
    window.addEventListener('resize', dismiss)
    document.addEventListener('scroll', dismiss, true)
    return () => {
      window.removeEventListener('resize', dismiss)
      document.removeEventListener('scroll', dismiss, true)
    }
  }, [open])
  function handleAction(action: 'rename' | 'delete') {
    handleClose()
    triggerRef.current?.focus()
    onAction(action)
  }
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      handleClose()
      triggerRef.current?.focus()
    }
    if (event.key === 'Tab') {
      handleClose()
      triggerRef.current?.focus()
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const items = Array.from(menuRef.current?.querySelectorAll('button') ?? [])
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    let next = (index + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length
    if (event.key === 'Home') next = 0
    if (event.key === 'End') next = items.length - 1
    items[next]?.focus()
  }
  return {
    triggerRef,
    menuRef,
    open,
    setOpen,
    position,
    handlePosition,
    handleOpen,
    handleAction,
    handleKeyDown,
  }
}
