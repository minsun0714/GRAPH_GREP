'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/client'
import { globalGraphApiAdapter, GraphApiError } from './graph/apiAdapter'
import type { Concept, ConceptSelection, GlobalGraphAdapter, Graph } from './graph/contracts'
import type { GraphView } from './graph/layout'

export function useGlobalGraph(
  adapter: GlobalGraphAdapter = globalGraphApiAdapter,
  onOpenWiki?: (selection: ConceptSelection) => void
) {
  const client = useQueryClient()
  const saved = client.getQueryData<{ query: string; selectedId: string | null; view: GraphView }>([
    'global-graph-view',
  ])
  const [query, setQuery] = useState(saved?.query ?? '')
  const [search, setSearch] = useState(saved?.query.trim() ?? '')
  const [graph, setGraph] = useState<Graph | null>(
    () => client.getQueryData(queryKeys.globalGraph(saved?.query.trim() ?? '')) ?? null
  )
  const [selectedId, setSelectedId] = useState<string | null>(saved?.selectedId ?? null)
  const [detailState, setDetailState] = useState<{
    key: string
    value: Concept | null
    error: string
  } | null>(null)
  const [detailAttempt, setDetailAttempt] = useState(0)
  const [canvasReady, setCanvasReady] = useState(Boolean(graph?.nodes.length))
  const view = useRef<GraphView>(saved?.view ?? { positions: {} })
  const validQuery = [...query].length <= 100
  const selected = graph?.nodes.find(({ id }) => id === selectedId)
  const result = useQuery({
    queryKey: queryKeys.globalGraph(search),
    queryFn: async ({ signal }) => {
      const next = await adapter.graph(search, signal)
      if (!signal.aborted) {
        // Retain the last successful canvas during errors and cancelled searches.
        setGraph((previous) => (previous?.revision === next.revision ? previous : next))
        if (next.nodes.length) setCanvasReady(true)
      }
      return next
    },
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
    const timer = setTimeout(() => setSearch(query.trim()), 250)
    return () => clearTimeout(timer)
  }, [query, validQuery])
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
  const detailKey = `${selected?.id}:${graph?.revision}:${detailAttempt}`
  useEffect(() => {
    if (!selected) return
    const controller = new AbortController()
    async function loadDetail(id: string) {
      try {
        const next = await adapter.concept(id, controller.signal)
        if (!controller.signal.aborted) setDetailState({ key: detailKey, value: next, error: '' })
      } catch {
        if (!controller.signal.aborted)
          setDetailState({
            key: detailKey,
            value: null,
            error: '출처를 불러오지 못했어요. 다시 시도해 주세요.',
          })
      }
    }
    void loadDetail(selected.id)
    return () => controller.abort()
  }, [adapter, selected, detailKey])

  function remember(nextQuery = query, nextSelected = selectedId) {
    client.setQueryData(['global-graph-view'], {
      query: nextQuery,
      selectedId: nextSelected,
      view: view.current,
    })
  }
  function handleQuery(value: string) {
    setQuery(value)
    remember(value)
  }
  function handleSelect(id: string) {
    setSelectedId(id)
    remember(query, id)
    const node = graph?.nodes.find((item) => item.id === id)
    if (node) onOpenWiki?.({ conceptId: id, wikiTarget: node.wikiTarget })
  }
  function handleViewChange(next: GraphView) {
    view.current = {
      positions: { ...view.current.positions, ...next.positions },
      viewport: next.viewport,
    }
    remember()
  }
  return {
    query,
    handleQuery,
    search,
    graph,
    loading,
    error,
    unauthorized,
    validQuery,
    canvasReady,
    selected,
    detail: detailState?.key === detailKey ? detailState.value : null,
    detailError: detailState?.key === detailKey ? detailState.error : '',
    view,
    handleViewChange,
    handleSelect,
    handleClose: () => {
      setSelectedId(null)
      remember(query, null)
    },
    handleRefresh,
    handleDetailRetry: () => setDetailAttempt((value) => value + 1),
  }
}
