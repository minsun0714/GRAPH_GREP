'use client'
import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { WikiSelection } from './wiki/contracts'
export function useWikiNavigation(scope: string) {
  const client = useQueryClient()
  const [view, setView] = useState<'chat' | 'list' | 'reader'>('chat')
  const [origin, setOrigin] = useState(scope)
  const [readers, setReaders] = useState<WikiSelection[]>([])
  const [selectedKey, setSelectedKey] = useState('')
  const [visit, setVisit] = useState(0)
  const trigger = useRef<HTMLElement | null>(null)
  const chatScroll = useRef(0)
  const visible = origin === scope ? view : 'chat'
  function remember() {
    if (visible !== 'chat') return
    trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    chatScroll.current = document.querySelector('[aria-label="대화 내용"]')?.scrollTop ?? 0
  }
  function handleOpen(selection: WikiSelection) {
    remember()
    void client.invalidateQueries({ queryKey: ['wiki', selection.conceptId] })
    const key = `${selection.conceptId}:${selection.sessionId ?? ''}`
    setReaders((items) =>
      items.some((item) => `${item.conceptId}:${item.sessionId ?? ''}` === key)
        ? items
        : [...items, selection]
    )
    setVisit((value) => value + 1)
    setSelectedKey(key)
    setOrigin(scope)
    setView('reader')
  }
  function handleList() {
    remember()
    setOrigin(scope)
    setView('list')
  }
  function handleClose() {
    setView('chat')
    requestAnimationFrame(() => {
      const element = document.querySelector('[aria-label="대화 내용"]')
      if (element) element.scrollTop = chatScroll.current
      if (trigger.current?.isConnected && trigger.current.getClientRects().length)
        trigger.current.focus({ preventScroll: true })
      else document.getElementById('conversation')?.focus({ preventScroll: true })
    })
  }
  return { visible, visit, readers, selectedKey, handleOpen, handleList, handleClose }
}
