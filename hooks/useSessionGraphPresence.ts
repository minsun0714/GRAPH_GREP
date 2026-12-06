'use client'
import { useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/client'
import { graphApiAdapter } from './graph/apiAdapter'

/** Observe the existing graph cache without starting a second polling loop. */
export function useSessionGraphPresence(sessionId: string | null) {
  const client = useQueryClient()
  const retryKeys = useRef(new Map<string, string>())
  const query = useQuery({
    queryKey: queryKeys.graph(sessionId ?? ''),
    queryFn: ({ signal }) => graphApiAdapter.graph(sessionId ?? '', signal),
    enabled: false,
  })
  const failed = query.data?.extractions.find((item) => item.status === 'failed')
  const retry = useMutation({
    mutationFn: async () => {
      if (failed) {
        const key = retryKeys.current.get(failed.id) ?? crypto.randomUUID()
        retryKeys.current.set(failed.id, key)
        await graphApiAdapter.retry(failed.id, key)
        retryKeys.current.delete(failed.id)
      }
      await client.invalidateQueries({ queryKey: queryKeys.graph(sessionId ?? '') })
    },
  })
  return {
    hasGraph: Boolean(sessionId && query.data?.nodes.length),
    discoveryError: Boolean(sessionId && (query.error || failed || retry.error)),
    retrying: retry.isPending,
    handleRetry: () => {
      if (!retry.isPending && sessionId) retry.mutate()
    },
  }
}
