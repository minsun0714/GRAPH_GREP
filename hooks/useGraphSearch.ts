'use client'
import { useEffect, useRef, useState } from 'react'
export function useGraphSearch() {
  const [open, setOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])
  function handleClose() {
    setOpen(false)
    buttonRef.current?.focus()
  }
  return { open, inputRef, buttonRef, handleToggle: () => setOpen((value) => !value), handleClose }
}
