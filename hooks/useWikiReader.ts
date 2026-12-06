'use client'
import { useRef, useState, useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/client'
import { WikiApiError, wikiError } from './wiki/apiAdapter'
import { wikiJobSchema, type WikiAdapter, type WikiJob, type WikiSelection } from './wiki/contracts'
import { readStored, writeStored } from './chat/storage'
import { z } from 'zod'
import { registerBatch, type BatchJobEntry } from './wiki/completions'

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
    enabled: true,
    retry: false,
  })
  const jobKey = ['wiki-active-job', selection.conceptId, selection.sessionId ?? null]
  const [job, setJob] = useState<WikiJob | null>(() => client.getQueryData(jobKey) ?? null)
  useEffect(
    () =>
      client.getQueryCache().subscribe((event) => {
        const key = event.query.queryKey
        if (
          event.type === 'updated' &&
          key[0] === 'wiki-active-job' &&
          key[1] === selection.conceptId &&
          key[2] === (selection.sessionId ?? null)
        ) {
          const next = event.query.state.data as WikiJob | undefined
          if (next) setJob(next)
        }
      }),
    [client, selection.conceptId, selection.sessionId]
  )
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const lock = useRef(false)
  const storageKey = `wiki-job:${selection.conceptId}:${selection.sessionId ?? ''}`
  const requestKey = useRef<string | null>(null)
  const [restoring, setRestoring] = useState(true)
  useEffect(() => {
    let cancelled = false
    async function restore() {
      await Promise.resolve()
      requestKey.current = readStored(`${storageKey}:request`, z.string())
      const stored = readStored(storageKey, wikiJobSchema)
      if (!cancelled && stored && (stored.status === 'pending' || stored.status === 'running'))
        setJob(stored)
      if (!cancelled) setRestoring(false)
    }
    void restore()
    return () => {
      cancelled = true
    }
  }, [storageKey])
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
    client.setQueryData(
      ['wiki-active-job', selection.conceptId, selection.sessionId ?? null],
      latest
    )
    setJob(latest)
    requestKey.current = null
    writeStored(storageKey, null)
    writeStored(`${storageKey}:request`, null)
    if (latest.status === 'completed') {
      void client.invalidateQueries({ queryKey: ['wiki', selection.conceptId] })
      void client.invalidateQueries({ queryKey: ['wiki-list'] })
      void client.invalidateQueries({ queryKey: queryKeys.graphs })
      void client.invalidateQueries({ queryKey: queryKeys.concepts })
    }
  }, [latest, client, selection.conceptId, selection.sessionId, storageKey])
  async function handleGenerate() {
    if (!selection.sessionId || lock.current || active || restoring) return
    lock.current = true
    setSending(true)
    setError(null)
    // batchId is shared across the success and recovery paths so the same job
    // is never registered in two batches.
    const batchId = crypto.randomUUID()
    const conceptTitle = document.data?.title ?? concept.data?.name ?? '해당 개념'
    function registerJob(job: WikiJob) {
      const entry: BatchJobEntry = {
        jobId: job.id,
        conceptId: job.conceptId,
        sessionId: job.sessionId,
      }
      registerBatch(client, batchId, [entry], { [job.conceptId]: conceptTitle })
    }
    try {
      requestKey.current ??= crypto.randomUUID()
      writeStored(`${storageKey}:request`, requestKey.current)
      const next = await adapter.generate(selection, requestKey.current)
      client.setQueryData<WikiJob[]>(['wiki-job-registry'], (current = []) => [
        ...current.filter((item) => item.id !== next.id),
        next,
      ])
      writeStored(storageKey, next)
      client.setQueryData(jobKey, next)
      setJob(next)
      registerJob(next)
      return next
    } catch (cause) {
      if (cause instanceof WikiApiError && cause.jobId) {
        try {
          const recovered = await adapter.job(cause.jobId)
          client.setQueryData<WikiJob[]>(['wiki-job-registry'], (current = []) => [
            ...current.filter((item) => item.id !== recovered.id),
            recovered,
          ])
          writeStored(storageKey, recovered)
          client.setQueryData(jobKey, recovered)
          setJob(recovered)
          registerJob(recovered)
          return recovered
        } catch (failure) {
          setError(failure)
        }
      } else setError(cause)
      // Unknown acceptance reuses the key; terminal rejection permits a new attempt.
      if (cause instanceof WikiApiError && cause.status < 500) {
        requestKey.current = null
        writeStored(`${storageKey}:request`, null)
      }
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
    busy: restoring || sending || active,
    generating: sending || active,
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
