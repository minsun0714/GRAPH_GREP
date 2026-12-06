'use client'
import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Message } from '@/types/api'
export function useMessageScroll(messages: Message[], partial: string, scope?: string) {
  const client = useQueryClient()
  const restored = useRef(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const previous = useRef({ first: '', height: 0 })
  const [showLatest, setShowLatest] = useState(false)
  useEffect(() => {
    const element = scrollRef.current
    if (!element) return
    const first = messages[0]?.id ?? ''
    const saved = scope ? client.getQueryData<number>(['chat-scroll', scope]) : undefined
    if (!restored.current && saved !== undefined) {
      element.scrollTop = saved
      follow.current = element.scrollHeight - element.scrollTop - element.clientHeight < 100
      previous.current = { first, height: element.scrollHeight }
      restored.current = true
      return
    }
    restored.current = true
    if (previous.current.first && first !== previous.current.first) {
      element.scrollTop += element.scrollHeight - previous.current.height
    } else if (follow.current) element.scrollTop = element.scrollHeight
    previous.current = { first, height: element.scrollHeight }
  }, [messages, partial, client, scope])
  function handleScroll() {
    const element = scrollRef.current
    if (!element) return
    follow.current = element.scrollHeight - element.scrollTop - element.clientHeight < 100
    if (scope) client.setQueryData(['chat-scroll', scope], element.scrollTop)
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
