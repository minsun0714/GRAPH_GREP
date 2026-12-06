'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { globalGraphApiAdapter, GraphApiError } from './graph/apiAdapter'
import type { Concept, ConceptSelection, GlobalGraphAdapter, Graph } from './graph/contracts'
import type { GraphView } from './graph/layout'

export function useGlobalGraph(
  adapter: GlobalGraphAdapter = globalGraphApiAdapter,
  onOpenWiki?: (selection: ConceptSelection) => void
) {
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [graph, setGraph] = useState<Graph | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [unauthorized, setUnauthorized] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detailState, setDetailState] = useState<{
    key: string
    value: Concept | null
    error: string
  } | null>(null)
  const [detailAttempt, setDetailAttempt] = useState(0)
  const [canvasReady, setCanvasReady] = useState(false)
  const view = useRef<GraphView>({ positions: {} })
  const validQuery = [...query].length <= 100
  const selected = graph?.nodes.find(({ id }) => id === selectedId)
  const handleRefresh = useCallback(() => setAttempt((value) => value + 1), [])

  useEffect(() => {
    if (!validQuery) return
    const timer = setTimeout(() => setSearch(query.trim()), 250)
    return () => clearTimeout(timer)
  }, [query, validQuery])
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      setLoading(true)
      setError('')
      try {
        const next = await adapter.graph(search, controller.signal)
        if (controller.signal.aborted) return
        setGraph((previous) => (previous?.revision === next.revision ? previous : next))
        if (next.nodes.length) setCanvasReady(true)
        setUnauthorized(false)
      } catch (cause) {
        if (controller.signal.aborted) return
        const expired = cause instanceof GraphApiError && cause.status === 401
        setUnauthorized(expired)
        setError(
          expired
            ? '로그인이 만료됐어요. 다시 로그인해 주세요.'
            : '그래프를 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요.'
        )
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    void load()
    return () => controller.abort()
  }, [adapter, search, attempt])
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

  function handleSelect(id: string) {
    setSelectedId(id)
    const node = graph?.nodes.find((item) => item.id === id)
    if (node?.wikiTarget) onOpenWiki?.({ conceptId: id, wikiTarget: node.wikiTarget })
  }
  function handleViewChange(next: GraphView) {
    view.current = {
      positions: { ...view.current.positions, ...next.positions },
      viewport: next.viewport,
    }
  }
  return {
    query,
    handleQuery: setQuery,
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
    handleClose: () => setSelectedId(null),
    handleRefresh,
    handleDetailRetry: () => setDetailAttempt((value) => value + 1),
  }
}
