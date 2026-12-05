'use client'
import { useEffect, useRef, useState } from 'react'
import type { Message } from '@/types/api'
export function useMessageScroll(messages: Message[], partial: string) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const previous = useRef({ first: '', height: 0 })
  const [showLatest, setShowLatest] = useState(false)
  useEffect(() => {
    const element = scrollRef.current
    if (!element) return
    const first = messages[0]?.id ?? ''
    if (previous.current.first && first !== previous.current.first) {
      element.scrollTop += element.scrollHeight - previous.current.height
    } else if (follow.current) element.scrollTop = element.scrollHeight
    previous.current = { first, height: element.scrollHeight }
  }, [messages, partial])
  function handleScroll() {
    const element = scrollRef.current
    if (!element) return
    follow.current = element.scrollHeight - element.scrollTop - element.clientHeight < 100
    previous.current.height = element.scrollHeight
    setShowLatest(!follow.current)
  }
  function handleLatest() {
    follow.current = true
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
    setShowLatest(false)
  }
  return { scrollRef, showLatest, handleScroll, handleLatest }
}
