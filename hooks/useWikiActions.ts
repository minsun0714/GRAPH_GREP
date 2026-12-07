'use client'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter, useSearchParams } from 'next/navigation'
import { useWikiContext } from './useWikiContext'
import { useWikiLibraryContext } from './useWikiLibrary'
import { wikiError, WikiApiError } from './wiki/apiAdapter'
import { z } from 'zod'
import { readStored, writeStored } from './chat/storage'
import { queryKeys } from '@/lib/query/client'
import type { WikiAdapter, WikiJob, WikiSelection } from './wiki/contracts'
import { registerBatch, type BatchJobEntry } from './wiki/completions'
export type WikiAction = 'read' | 'update' | 'delete'
export function useWikiActions(adapter: WikiAdapter, selection: WikiSelection) {
  const client = useQueryClient()
  const router = useRouter()
  const search = useSearchParams()
  const { storageScope, forgetConcept } = useWikiLibraryContext()
  const { handleChooseSource } = useWikiContext()
  const [menuOpen, setMenuOpen] = useState(false)
  const [action, setAction] = useState<WikiAction | null>(null)
  const [sourceId, setSourceId] = useState(selection.sessionId ?? '')
  const [dialogElement, setDialogElement] = useState<HTMLDialogElement | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const lock = useRef(false)
  const requestKeys = useRef(new Map<string, string>())
  useEffect(() => {
    if (!menuOpen) return
    menuRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
    function outside(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !menuRef.current?.contains(event.target) &&
        !triggerRef.current?.contains(event.target)
      )
        setMenuOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [menuOpen])
  useEffect(() => {
    if (action && dialogElement && !dialogElement.open) dialogElement.showModal()
  }, [action, dialogElement])
  function handleMenuKey(event: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []
    )
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    if (event.key === 'Escape') {
      event.preventDefault()
      setMenuOpen(false)
      triggerRef.current?.focus()
    }
    if (event.key === 'Tab') setMenuOpen(false)
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    let next =
      event.key === 'ArrowUp'
        ? (index - 1 + items.length) % items.length
        : (index + 1) % items.length
    if (event.key === 'Home') next = 0
    if (event.key === 'End') next = items.length - 1
    items[next]?.focus()
  }
  function handleAction(next: WikiAction) {
    setMenuOpen(false)
    setError('')
    setSourceId(selection.sessionId ?? '')
    setAction(next)
  }
  function handleClose() {
    if (lock.current) return
    dialogElement?.close()
    setAction(null)
    triggerRef.current?.focus()
  }
  async function startUpdate() {
    const target = { conceptId: selection.conceptId, sessionId: sourceId }
    const storageKey = `wiki-job:${selection.conceptId}:${sourceId}`
    const key =
      requestKeys.current.get(sourceId) ??
      readStored(`${storageKey}:request`, z.string()) ??
      crypto.randomUUID()
    writeStored(`${storageKey}:request`, key)
    requestKeys.current.set(sourceId, key)
    let job: WikiJob
    try {
      job = await adapter.generate(target, key)
    } catch (cause) {
      if (cause instanceof WikiApiError && cause.jobId) job = await adapter.job(cause.jobId)
      else {
        if (cause instanceof WikiApiError && cause.status < 500)
          requestKeys.current.delete(sourceId)
        throw cause
      }
    }
    requestKeys.current.delete(sourceId)
    writeStored(`${storageKey}:request`, null)
    client.setQueryData(['wiki-active-job', selection.conceptId, sourceId], job)
    client.setQueryData<WikiJob[]>(['wiki-job-registry'], (current = []) => [
      ...current.filter((item) => item.id !== job.id),
      job,
    ])
    writeStored(`wiki-job:${selection.conceptId}:${sourceId}`, job)
    // Batch of one — look up title from any cached wiki entry for this concept.
    const batchId = crypto.randomUUID()
    const wikiEntries = client.getQueriesData<{ title?: string }>({
      queryKey: ['wiki', selection.conceptId],
    })
    const wikiTitle = wikiEntries.find(([, data]) => data?.title)?.[1]?.title ?? '해당 개념'
    const entry: BatchJobEntry = {
      jobId: job.id,
      conceptId: job.conceptId,
      sessionId: job.sessionId,
    }
    registerBatch(client, batchId, [entry], { [job.conceptId]: wikiTitle })
    // Polling survives route navigation through the existing global job monitor.
    handleChooseSource(sourceId)
  }
  async function handleConfirm() {
    if (lock.current || !action || (action === 'update' && !sourceId)) return
    if (action === 'read') {
      handleClose()
      handleChooseSource(sourceId)
      return
    }
    lock.current = true
    setPending(true)
    setError('')
    try {
      if (action === 'update') await startUpdate()
      else {
        await adapter.remove(selection.conceptId)
        forgetConcept?.(selection.conceptId)
        for (const key of [
          ['wiki', selection.conceptId],
          ['wiki-list'],
          queryKeys.graphs,
          queryKeys.concepts,
        ])
          void client.invalidateQueries({ queryKey: key })
        try {
          localStorage.removeItem(`${storageScope}:last`)
        } catch {
          /* Resume storage is optional. */
        }
        const q = search.get('q')
        router.replace(`/wiki${q ? `?q=${encodeURIComponent(q)}` : ''}`, { scroll: false })
      }
      lock.current = false
      handleClose()
    } catch (cause) {
      setError(wikiError(cause))
    } finally {
      lock.current = false
      setPending(false)
    }
  }
  return {
    menuOpen,
    action,
    sourceId,
    setSourceId,
    dialogElement,
    setDialogElement,
    pending,
    error,
    triggerRef,
    menuRef,
    handleMenuKey,
    handleAction,
    handleClose,
    handleConfirm,
    handleDismissMenu: () => setMenuOpen(false),
    handleToggle: () => setMenuOpen((value) => !value),
  }
}
