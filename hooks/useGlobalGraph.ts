'use client'
import { useSearchParams, usePathname } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/client'
import { globalGraphApiAdapter, GraphApiError } from './graph/apiAdapter'
import type { GlobalGraphAdapter, Graph } from './graph/contracts'
import type { GraphView } from './graph/layout'

export function useGlobalGraph(adapter: GlobalGraphAdapter = globalGraphApiAdapter) {
  const client = useQueryClient()
  const params = useSearchParams()
  const pathname = usePathname()
  const tag = params.get('tag') ?? ''
  const urlQuery = params.get('q') ?? ''
  const saved = client.getQueryData<{ query: string; selectedId: string | null; view: GraphView }>([
    'global-graph-view',
  ])
  const [draft, setDraft] = useState({ url: urlQuery, value: urlQuery })
  if (draft.url !== urlQuery) setDraft({ url: urlQuery, value: urlQuery })
  const query = draft.url === urlQuery ? draft.value : urlQuery
  const search = urlQuery.trim()
  const [graph, setGraph] = useState<Graph | null>(
    () => client.getQueryData(queryKeys.globalGraph(search, tag)) ?? null
  )
  const [selectedId, setSelectedId] = useState<string | null>(saved?.selectedId ?? null)
  const [canvasReady, setCanvasReady] = useState(Boolean(graph?.nodes.length))
  const view = useRef<GraphView>(saved?.view ?? { positions: {} })
  const [liveView, setLiveView] = useState<GraphView>(saved?.view ?? { positions: {} })
  const validQuery = [...query].length <= 100
  const selected = graph?.nodes.find(({ id }) => id === selectedId)
  const result = useQuery({
    queryKey: queryKeys.globalGraph(search, tag),
    queryFn: async ({ signal }) => {
      const next = await adapter.graph(search, signal, tag)
      if (!signal.aborted) {
        // Retain the last successful canvas during errors and cancelled searches.
        setGraph((previous) => (previous?.revision === next.revision ? previous : next))
        if (next.nodes.length) setCanvasReady(true)
      }
      return next
    },
    refetchInterval: (query) =>
      !query.state.error &&
      query.state.data?.nodes.some(
        (node) => node.knowledgeStatus === 'pending' || node.knowledgeStatus === 'running'
      )
        ? 2000
        : false,
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  const { refetch } = result
  const handleRefresh = useCallback(() => {
    void refetch()
  }, [refetch])
  const loading = result.isFetching
  const unauthorized = result.error instanceof GraphApiError && result.error.status === 401
  let error = ''
  if (result.error)
    error = unauthorized
      ? '로그인이 만료됐어요. 다시 로그인해 주세요.'
      : '그래프를 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요.'

  useEffect(() => {
    if (!validQuery) return
    if (query === urlQuery) return
    const timer = setTimeout(() => {
      const next = new URLSearchParams(window.location.search)
      if (query.trim()) next.set('q', query.trim())
      else next.delete('q')
      window.history.replaceState(null, '', `${pathname}${next.size ? `?${next}` : ''}`)
    }, 250)
    return () => clearTimeout(timer)
  }, [query, validQuery, urlQuery, pathname])
  useEffect(() => {
    const handleResume = () => {
      if (document.visibilityState === 'visible') handleRefresh()
    }
    window.addEventListener('focus', handleResume)
    window.addEventListener('online', handleResume)
    document.addEventListener('visibilitychange', handleResume)
    return () => {
      window.removeEventListener('focus', handleResume)
      window.removeEventListener('online', handleResume)
      document.removeEventListener('visibilitychange', handleResume)
    }
  }, [handleRefresh])
  function remember(nextQuery = query, nextSelected = selectedId) {
    client.setQueryData(['global-graph-view'], {
      query: nextQuery,
      selectedId: nextSelected,
      view: view.current,
    })
  }
  function handleQuery(value: string) {
    setDraft({ url: urlQuery, value })
    remember(value)
  }
  function handleSelect(id: string) {
    const next = selectedId === id ? null : id
    setSelectedId(next)
    remember(query, next)
  }
  function handleViewChange(next: GraphView) {
    view.current = {
      positions: { ...view.current.positions, ...next.positions },
      viewport: next.viewport,
    }
    setLiveView(view.current)
    remember()
  }
  return {
    query,
    handleQuery,
    search,
    tag,
    graph,
    loading,
    error,
    unauthorized,
    validQuery,
    canvasReady,
    selected,
    view,
    liveView,
    handleViewChange,
    handleSelect,
    handleClose: () => {
      setSelectedId(null)
      remember(query, null)
    },
    handleRefresh,
    clearFilters: () => {
      setDraft({ url: urlQuery, value: '' })
      window.history.pushState(null, '', pathname)
    },
  }
}
