'use client'
import { useState } from 'react'

export function useWikiSidebar() {
  const [expanded, setExpanded] = useState(true)
  function handleToggle() {
    setExpanded((current) => !current)
  }
  return { expanded, handleToggle }
}
