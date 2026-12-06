'use client'
import { useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/client'
import { useRouter } from 'next/navigation'
import { example } from '@/lib/guest/example'
import { browserDraftAdapter } from '@/lib/guest/browserDraft'
import { serverDraftAdapter } from '@/lib/guest/serverDraft'
import { useGuestAuth } from './useGuestAuth'
import type { GuestDraft, GuestDraftAdapter } from '@/lib/guest/contracts'

export function useGuestExperience(adapter: GuestDraftAdapter = serverDraftAdapter) {
  const router = useRouter()
  const client = useQueryClient()
  const saveDraft = useMutation({
    mutationFn: async (draft: GuestDraft) => {
      await adapter.save(draft)
    },
  })
  const { user, authReady, authError } = useGuestAuth()
  const [exampleOpen, setExampleOpen] = useState(false)
  const [suggestionNotice, setSuggestionNotice] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const [question, setQuestion] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [readingWiki, setReadingWiki] = useState(false)
  const [panel, setPanel] = useState<'conversation' | 'graph'>('conversation')
  const [error, setError] = useState('')
  const [isReady, setIsReady] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const conversationRef = useRef<HTMLDivElement>(null)
  const wikiRef = useRef<HTMLElement>(null)
  const returnRef = useRef<HTMLHeadingElement>(null)
  const scrollTop = useRef(0)
  const selected = example.concepts.find((c) => c.id === selectedId)

  useEffect(() => {
    let active = true
    async function restoreDraft() {
      try {
        const local = await browserDraftAdapter.read()
        if (active && local) {
          setQuestion(local.question)
          setExampleOpen(local.exampleOpen)
          setSelectedId(local.selectedId)
          setReadingWiki(local.readingWiki)
          setPanel(local.panel)
        }
        const draft = await client.fetchQuery({
          queryKey: queryKeys.guestDraft,
          queryFn: () => adapter.read(),
          staleTime: 0,
        })
        if (!active || !draft) return
        setExampleOpen(draft.exampleOpen)
        setQuestion(draft.question)
        setSelectedId(draft.selectedId)
        setReadingWiki(draft.readingWiki && example.concepts.some((c) => c.id === draft.selectedId))
        setPanel(draft.panel)
        scrollTop.current = draft.scrollTop
        requestAnimationFrame(() => {
          if (conversationRef.current) conversationRef.current.scrollTop = draft.scrollTop
        })
      } catch {
        if (active)
          setError(
            '이 브라우저에서 초안을 불러올 수 없어요. 입력한 질문은 이동 전에 복사해 주세요.'
          )
      } finally {
        if (active) setIsReady(true)
      }
    }
    void restoreDraft()
    return () => {
      active = false
    }
  }, [adapter, client])

  function handleOpenExample() {
    setExampleOpen(true)
    requestAnimationFrame(() => returnRef.current?.focus())
  }
  function handleCloseExample() {
    setExampleOpen(false)
    requestAnimationFrame(() => inputRef.current?.focus())
  }
  function handleSuggestion(value: string) {
    if (question.trim()) {
      setSuggestionNotice(
        '작성 중인 질문을 유지했어요. 다른 질문을 선택하려면 입력을 먼저 지워 주세요.'
      )
    } else {
      setQuestion(value)
      setSuggestionNotice('질문을 입력했어요. 내용을 확인하고 전송해 주세요.')
    }
    inputRef.current?.focus()
  }
  function handleSelect(id: string) {
    if (!readingWiki) scrollTop.current = conversationRef.current?.scrollTop ?? 0
    setSelectedId(id)
    setReadingWiki(true)
    setPanel('conversation')
    requestAnimationFrame(() => wikiRef.current?.focus())
  }
  function handleReturn() {
    setReadingWiki(false)
    requestAnimationFrame(() => {
      if (conversationRef.current) conversationRef.current.scrollTop = scrollTop.current
      returnRef.current?.focus({ preventScroll: true })
    })
  }
  async function handleLogin(intent: GuestDraft['intent']) {
    if (!isReady || !authReady || authError || isSaving) return
    if (user) {
      setSuggestionNotice('로그인됐어요. 채팅 연결 준비 중이라 질문은 전송되지 않아요.')
      return
    }
    if (intent === 'send' && !question.trim()) return
    setIsSaving(true)
    try {
      await saveDraft.mutateAsync({
        exampleOpen,
        question,
        intent,
        selectedId,
        readingWiki,
        panel,
        scrollTop: readingWiki ? scrollTop.current : (conversationRef.current?.scrollTop ?? 0),
      })
      router.push(`/login?intent=${intent}&returnTo=%2F`)
    } catch {
      setIsSaving(false)
      setError(
        '질문을 임시 저장하지 못해 이동하지 않았어요. 입력은 유지했어요. 네트워크와 브라우저 저장 공간을 확인하고 다시 시도해 주세요.'
      )
    }
  }
  return {
    user,
    authError,
    exampleOpen,
    suggestionNotice,
    inputRef,
    handleOpenExample,
    handleCloseExample,
    handleSuggestion,
    isReady: isReady && authReady && !authError,
    isSaving,
    question,
    setQuestion,
    selected,
    readingWiki,
    panel,
    setPanel,
    error,
    conversationRef,
    wikiRef,
    returnRef,
    handleSelect,
    handleReturn,
    handleLogin,
  }
}
