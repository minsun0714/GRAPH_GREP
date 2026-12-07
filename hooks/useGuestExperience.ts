'use client'
import { useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/client'
import { useRouter } from 'next/navigation'
import { browserDraftAdapter } from '@/lib/guest/browserDraft'
import { DraftSaveError, serverDraftAdapter } from '@/lib/guest/serverDraft'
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
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const [question, setQuestion] = useState('')
  const [error, setError] = useState('')
  const [isReady, setIsReady] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    let active = true
    async function restoreDraft() {
      try {
        const local = await browserDraftAdapter.read()
        if (active && local) setQuestion(local.question)
        const draft = await client.fetchQuery({
          queryKey: queryKeys.guestDraft,
          queryFn: () => adapter.read(),
          staleTime: 0,
        })
        if (active && draft && !local) setQuestion(draft.question)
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

  function handleSuggestion(value: string) {
    if (!question.trim()) setQuestion(value)
    inputRef.current?.focus()
  }

  async function handleLogin(intent: GuestDraft['intent']) {
    if (!isReady || !authReady || authError || isSaving) return
    if (intent === 'send' && !question.trim()) return
    setIsSaving(true)
    setError('')
    try {
      await saveDraft.mutateAsync({ question, intent })
      setIsSaving(false)
      router.push(`/login?intent=${intent}&returnTo=%2F`)
    } catch (cause) {
      setIsSaving(false)
      setError(
        cause instanceof DraftSaveError
          ? cause.message
          : '질문을 임시 저장하지 못해 이동하지 않았어요. 입력은 유지했어요. 네트워크와 브라우저 저장 공간을 확인하고 다시 시도해 주세요.'
      )
    }
  }

  return {
    user,
    authError,
    inputRef,
    handleSuggestion,
    isReady: isReady && authReady && !authError,
    isSaving,
    question,
    setQuestion,
    error,
    handleLogin,
  }
}
