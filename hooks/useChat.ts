'use client'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { apiAdapter, errorMessage } from './chat/apiAdapter'
import type { ChatAdapter } from './chat/contracts'
import { ChatController, EMPTY_CHAT } from './chat/controller'

export function useChat(userId: string, adapter: ChatAdapter = apiAdapter) {
  const router = useRouter()
  const pathname = usePathname()
  const search = useSearchParams()
  const sessionId = pathname.startsWith('/chat/') ? decodeURIComponent(pathname.slice(6)) : null
  const scope = sessionId ?? 'new'
  const [controller] = useState(() => new ChatController(adapter, userId))
  const snapshot = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getServerSnapshot
  )
  const state = snapshot[scope] ?? EMPTY_CHAT
  const [handoffError, setHandoffError] = useState('')
  const [handoffLoading, setHandoffLoading] = useState(false)
  const handled = useRef(false)
  const handoff = search.get('handoff')
  const [handoffAttempt, setHandoffAttempt] = useState(0)

  useEffect(() => {
    controller.activate()
    controller.setAcceptedHandler((id, origin) => {
      if (controller.activeScope === origin && origin === 'new')
        router.replace(`/chat/${encodeURIComponent(id)}`, { scroll: false })
    })
    return () => controller.dispose()
  }, [controller, router])
  useEffect(() => {
    controller.setScope(scope)
    void controller.load(scope)
    function handleResume() {
      const current = controller.state(scope)
      if (current.phase === 'recovering' && current.generationId)
        controller.recover(scope, current.generationId)
      else void controller.load(scope)
    }
    window.addEventListener('online', handleResume)
    window.addEventListener('focus', handleResume)
    return () => {
      window.removeEventListener('online', handleResume)
      window.removeEventListener('focus', handleResume)
    }
  }, [controller, scope])
  useEffect(() => {
    if (!handoff || sessionId || handled.current) return
    let active = true
    async function receive() {
      setHandoffLoading(true)
      setHandoffError('')
      try {
        const draft = await adapter.draft()
        if (!active) return
        await controller.load('new')
        if (!active) return
        handled.current = true
        if (draft?.status === 'sent' && draft.delivery && handoff === 'send') {
          router.replace(`/chat/${encodeURIComponent(draft.delivery.sessionId)}`, { scroll: false })
          controller.recover(draft.delivery.sessionId, draft.delivery.generationId)
          return
        } else if (draft?.status === 'pending') {
          if (!controller.state('new').question) controller.setQuestion('new', draft.question)
          // URL intent can only restrict sending. The server's intent must agree.
          if (handoff === 'send' && draft.intent === 'send') {
            if (controller.state('new').pending) await controller.retry('new')
            else await controller.send('new', { draftId: draft.id })
            return
          }
        }
        if (controller.activeScope === 'new' && !controller.state('new').generationId)
          router.replace('/chat', { scroll: false })
      } catch (error) {
        if (active) setHandoffError(errorMessage(error))
      } finally {
        if (active) setHandoffLoading(false)
      }
    }
    void receive()
    return () => {
      active = false
    }
  }, [adapter, controller, handoff, handoffAttempt, router, sessionId])

  const handleNew = useCallback(() => {
    router.push('/chat')
  }, [router])
  return {
    state,
    scope,
    sessionId,
    controller,
    handoffError,
    handoffLoading: Boolean(handoff && !sessionId) && handoffLoading,
    handleNew,
    handleHandoffRetry: () => {
      handled.current = false
      setHandoffAttempt((value) => value + 1)
    },
    handleQuestion: (value: string) => controller.setQuestion(scope, value),
    handleSend: () => controller.send(scope),
    handleRetry: () => controller.retry(scope),
    handleReload: () => controller.load(scope),
    handleCancel: () => controller.cancel(scope),
    handleOlder: () => controller.older(scope),
  }
}
export type ChatWorkspaceModel = ReturnType<typeof useChat>
