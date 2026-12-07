'use client'
import { useEffect, useState } from 'react'

export function useMobileKeyboard() {
  const [state, setState] = useState<{ open: boolean; height?: number }>({ open: false })
  useEffect(() => {
    const viewport = window.visualViewport
    let baseline = window.innerHeight
    let previousWidth = window.innerWidth
    let frame = 0
    function update() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const mobile = window.innerWidth < 768
        const input = document.activeElement
        const composing =
          input instanceof HTMLTextAreaElement && Boolean(input.closest('#conversation'))
        const height = viewport?.height ?? window.innerHeight
        if (!composing || previousWidth !== window.innerWidth) baseline = window.innerHeight
        previousWidth = window.innerWidth
        const open = mobile && composing && (viewport?.scale ?? 1) === 1 && baseline - height > 120
        setState((current) =>
          current.open === open && current.height === (open ? height : undefined)
            ? current
            : { open, height: open ? height : undefined }
        )
      })
    }
    viewport?.addEventListener('resize', update)
    window.addEventListener('resize', update)
    document.addEventListener('focusin', update)
    document.addEventListener('focusout', update)
    return () => {
      cancelAnimationFrame(frame)
      viewport?.removeEventListener('resize', update)
      window.removeEventListener('resize', update)
      document.removeEventListener('focusin', update)
      document.removeEventListener('focusout', update)
    }
  }, [])
  return state
}
