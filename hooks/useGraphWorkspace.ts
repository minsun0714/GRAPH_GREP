'use client'
import { useEffect, useState } from 'react'
import type { GraphView } from './graph/layout'
export function useGraphWorkspace() {
  const [mobilePanel, setMobilePanel] = useState<'chat' | 'graph'>('chat')
  const [desktop, setDesktop] = useState(false)
  const [views] = useState(() => new Map<string, GraphView>())
  useEffect(() => {
    const media = window.matchMedia('(min-width: 1280px)')
    const handleChange = () => setDesktop(media.matches)
    handleChange()
    media.addEventListener('change', handleChange)
    return () => media.removeEventListener('change', handleChange)
  }, [])
  return {
    mobilePanel,
    handlePanel: setMobilePanel,
    graphVisible: desktop || mobilePanel === 'graph',
    views,
  }
}
