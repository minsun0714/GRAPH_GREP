'use client'
import { useRef, useState, useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/client'
import { WikiApiError, wikiError } from './wiki/apiAdapter'
import type { WikiAdapter, WikiJob, WikiSelection } from './wiki/contracts'

export function useWikiReader(selection: WikiSelection, adapter: WikiAdapter) {
  const client = useQueryClient()
  const key = ['wiki', selection.conceptId, selection.sessionId ?? null]
  const document = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => adapter.read(selection, signal),
    retry: false,
  })
  const missing = document.error instanceof WikiApiError && document.error.code === 'WIKI_NOT_FOUND'
  const concept = useQuery({
    queryKey: ['wiki-concept', selection.conceptId, selection.sessionId],
    queryFn: ({ signal }) => adapter.concept(selection, signal),
    enabled: missing,
    retry: false,
  })
  const [job, setJob] = useState<WikiJob | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const lock = useRef(false)
  const requestKey = useRef<string | null>(null)
  const processed = useRef<string | null>(null)
  const active = job?.status === 'pending' || job?.status === 'running'
  const status = useQuery({
    queryKey: ['wiki-job', job?.id],
    queryFn: ({ signal }) => adapter.job(job!.id, signal),
    enabled: Boolean(active),
    refetchInterval: (query) => (query.state.error ? false : 2000),
    retry: false,
  })
  const latest = status.data ?? job
  useEffect(() => {
    if (
      !latest ||
      (latest.status !== 'completed' && latest.status !== 'failed') ||
      processed.current === latest.id
    )
      return
    processed.current = latest.id
    setJob(latest)
    requestKey.current = null
    if (latest.status === 'completed') {
      void client.invalidateQueries({ queryKey: ['wiki', selection.conceptId] })
      void client.invalidateQueries({ queryKey: ['wiki-list'] })
      void client.invalidateQueries({ queryKey: queryKeys.graphs })
      void client.invalidateQueries({ queryKey: queryKeys.concepts })
    }
  }, [latest, client, selection.conceptId])
  async function handleGenerate() {
    if (!selection.sessionId || lock.current || active) return
    lock.current = true
    setSending(true)
    setError(null)
    try {
      requestKey.current ??= crypto.randomUUID()
      const next = await adapter.generate(selection, requestKey.current)
      setJob(next)
    } catch (cause) {
      if (cause instanceof WikiApiError && cause.jobId) {
        try {
          setJob(await adapter.job(cause.jobId))
          return
        } catch (failure) {
          setError(failure)
        }
      } else setError(cause)
      // Unknown acceptance reuses the key; terminal rejection permits a new attempt.
      if (cause instanceof WikiApiError && cause.status < 500) requestKey.current = null
    } finally {
      lock.current = false
      setSending(false)
    }
  }
  const failure = error ?? status.error ?? (!missing ? document.error : concept.error)
  return {
    wiki: missing ? undefined : document.data,
    concept: concept.data,
    loading: document.isPending || (missing && concept.isPending),
    missing,
    job: latest,
    busy: sending || active,
    error: failure ? wikiError(failure) : '',
    authExpired: failure instanceof WikiApiError && failure.status === 401,
    handleGenerate,
    handleReload: () => {
      setError(null)
      if (active) void status.refetch()
      else {
        void document.refetch()
        if (missing) void concept.refetch()
      }
    },
  }
}
