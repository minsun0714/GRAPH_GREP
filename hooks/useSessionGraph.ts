'use client'
import { useEffect, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { graphApiAdapter, graphErrorMessage } from './graph/apiAdapter'
import type { GraphAdapter } from './graph/contracts'
import { queryKeys } from '@/lib/query/client'

export function useSessionGraph(
  sessionId: string,
  enabled: boolean,
  refreshKey: string,
  adapter: GraphAdapter = graphApiAdapter
) {
  const client = useQueryClient()
  const retryLock = useRef(false)
  const retryKeys = useRef(new Map<string, string>())
  const query = useQuery({
    queryKey: queryKeys.graph(sessionId),
    queryFn: ({ signal }) => adapter.graph(sessionId, signal),
    enabled,
    refetchInterval: (query) =>
      query.state.data?.extractions.some(
        (item) => item.status === 'pending' || item.status === 'running'
      )
        ? 2000
        : false,
  })
  useEffect(() => {
    void client.invalidateQueries({ queryKey: queryKeys.graph(sessionId) })
  }, [client, sessionId, refreshKey])
  const retry = useMutation({
    mutationFn: async (id: string) => {
      const key = retryKeys.current.get(id) ?? crypto.randomUUID()
      retryKeys.current.set(id, key)
      return adapter.retry(id, key)
    },
    onSuccess: (_, id) => {
      retryKeys.current.delete(id)
    },
    onSettled: async () => {
      await client.invalidateQueries({ queryKey: queryKeys.graph(sessionId) })
    },
  })
  const error = retry.error ?? query.error
  return {
    graph: query.data ?? null,
    loading: query.isPending,
    error: error ? graphErrorMessage(error) : '',
    retrying: retry.isPending ? [retry.variables] : [],
    handleRefresh: async () => {
      if (enabled) await query.refetch()
    },
    handleRetry: async (id: string) => {
      if (
        retryLock.current ||
        query.data?.extractions.find((item) => item.id === id)?.status !== 'failed'
      )
        return
      retryLock.current = true
      try {
        await retry.mutateAsync(id)
      } catch {
        /* Exposed through mutation.error. */
      } finally {
        retryLock.current = false
      }
    },
  }
}
