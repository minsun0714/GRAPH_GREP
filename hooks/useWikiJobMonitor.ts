'use client'
import { useEffect } from 'react'
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { wikiApiAdapter } from './wiki/apiAdapter'
import { wikiJobSchema, type WikiJob } from './wiki/contracts'
import { readStored, writeStored } from './chat/storage'
import { queryKeys } from '@/lib/query/client'
import {
  batchRegistryStorageKey,
  persistBatchRegistry,
  restoreBatchRegistry,
  tryResolveBatches,
  wikiBatchArraySchema,
} from './wiki/completions'

/** Lives in the authenticated layout, so leaving a document does not stop job observation. */
export function useWikiJobMonitor(userId: string) {
  const client = useQueryClient()
  const registry = useQuery<WikiJob[]>({
    queryKey: ['wiki-job-registry'],
    queryFn: async () => [],
    initialData: [],
    staleTime: Infinity,
  })
  useEffect(() => {
    const jobKey = `graphgrep:wiki-jobs:${userId}`
    const stored = readStored(jobKey, wikiJobSchema.array()) ?? []
    client.setQueryData<WikiJob[]>(['wiki-job-registry'], (current = []) => [
      ...new Map([...stored, ...current].map((job) => [job.id, job])).values(),
    ])

    const batchKey = batchRegistryStorageKey(userId)
    const storedBatches = readStored(batchKey, wikiBatchArraySchema) ?? []
    restoreBatchRegistry(client, storedBatches)

    const unsubJobs = client.getQueryCache().subscribe((event) => {
      if (event.query.queryKey[0] === 'wiki-job-registry')
        writeStored(jobKey, event.query.state.data)
    })
    const unsubBatches = persistBatchRegistry(client, batchKey, writeStored)
    return () => {
      unsubJobs()
      unsubBatches()
    }
  }, [client, userId])
  const results = useQueries({
    queries: registry.data.map((job) => ({
      queryKey: ['wiki-job', job.id],
      queryFn: ({ signal }: { signal: AbortSignal }) => wikiApiAdapter.job(job.id, signal),
      refetchInterval: 2000,
      retry: false,
    })),
  })
  useEffect(() => {
    const finished = results.flatMap((result) => {
      const job = result.data
      return job && (job.status === 'completed' || job.status === 'failed') ? [job] : []
    })
    if (!finished.length) return

    // Resolve batches before invalidating so wiki cache titles are still readable.
    tryResolveBatches(client, finished)

    const ids = new Set(finished.map((job) => job.id))
    client.setQueryData<WikiJob[]>(['wiki-job-registry'], (current = []) =>
      current.filter((job) => !ids.has(job.id))
    )
    for (const job of finished) {
      client.setQueryData(['wiki-active-job', job.conceptId, job.sessionId], job)
      void client.invalidateQueries({ queryKey: queryKeys.graphs })
      if (job.status === 'completed') {
        void client.invalidateQueries({ queryKey: ['wiki', job.conceptId] })
        void client.invalidateQueries({ queryKey: ['wiki-list'] })
        void client.invalidateQueries({ queryKey: queryKeys.graphs })
        void client.invalidateQueries({ queryKey: queryKeys.concepts })
      }
    }
  }, [results, client])
}
