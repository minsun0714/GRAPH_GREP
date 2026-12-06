'use client'
import { useEffect, useRef } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'

export function useComposeFocus(ready: boolean) {
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const search = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()
  useEffect(() => {
    if (!ready || search.get('compose') !== '1') return
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true })
      const next = new URLSearchParams(search)
      next.delete('compose')
      router.replace(`${pathname}${next.size ? `?${next}` : ''}`, { scroll: false })
    })
    return () => cancelAnimationFrame(frame)
  }, [ready, search, pathname, router])
  return inputRef
}
