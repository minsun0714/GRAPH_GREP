'use client'
import { useRouter, useSearchParams } from 'next/navigation'
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import type { WikiAdapter, WikiSummary } from './wiki/contracts'
import { wikiError } from './wiki/apiAdapter'
import { queryKeys } from '@/lib/query/client'
export function useWikiList(adapter: WikiAdapter, enabled: boolean) {
  const router = useRouter()
  const q = useSearchParams().get('q') ?? ''
  const [input, setInput] = useState(q)
  const [target, setTarget] = useState<WikiSummary | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const trigger = useRef<HTMLElement | null>(null)
  const lock = useRef(false)
  const client = useQueryClient()
  const query = useInfiniteQuery({
    queryKey: ['wiki-list', q],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => adapter.list(q, pageParam, signal),
    getNextPageParam: (page) => page.page.nextCursor ?? undefined,
    enabled,
    retry: false,
  })
  useEffect(() => {
    if (target) dialogRef.current?.showModal()
  }, [target])
  useEffect(() => {
    if (enabled) headingRef.current?.focus({ preventScroll: true })
  }, [enabled])
  function handleDelete(item: WikiSummary) {
    trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setTarget(item)
    setError('')
  }
  function handleCancel() {
    if (lock.current) return
    dialogRef.current?.close()
    setTarget(null)
    if (trigger.current?.isConnected) trigger.current.focus()
    else headingRef.current?.focus()
  }
  async function handleConfirm() {
    if (!target || lock.current) return
    lock.current = true
    setDeleting(true)
    setError('')
    try {
      await adapter.remove(target.conceptId)
      void client.invalidateQueries({ queryKey: ['wiki', target.conceptId] })
      await client.invalidateQueries({ queryKey: ['wiki-list'] })
      void client.invalidateQueries({ queryKey: queryKeys.graphs })
      void client.invalidateQueries({ queryKey: queryKeys.concepts })
      setNotice(`${target.title} 위키를 삭제했어요. 개념과 대화는 남아 있어요.`)
      lock.current = false
      handleCancel()
    } catch (cause) {
      setError(wikiError(cause))
    } finally {
      lock.current = false
      setDeleting(false)
    }
  }
  function handleSearch() {
    if ([...input.trim()].length > 100) return
    const search = new URLSearchParams()
    if (input.trim()) search.set('q', input.trim())
    router.replace(`/wiki${search.size ? `?${search}` : ''}`, { scroll: false })
    setNotice('')
    if (q === input.trim()) void query.refetch()
  }
  return {
    query,
    input,
    setInput,
    q,
    items: query.data?.pages.flatMap((page) => page.data) ?? [],
    target,
    deleting,
    error,
    notice,
    dialogRef,
    headingRef,
    handleDelete,
    handleCancel,
    handleConfirm,
    handleSearch,
  }
}
