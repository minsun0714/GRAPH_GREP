'use client'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { graphApiAdapter } from './graph/apiAdapter'
import type { GraphAdapter } from './graph/contracts'
import { GRAPH_CHANGED, GraphController } from './graph/controller'

/** Mount with key=sessionId. enabled is false when the mobile graph panel is hidden. */
export function useSessionGraph(
  sessionId: string,
  enabled: boolean,
  refreshKey: string,
  adapter: GraphAdapter = graphApiAdapter
) {
  const [controller] = useState(() => new GraphController(adapter, sessionId))
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getServerSnapshot
  )
  useEffect(() => {
    const handleVisibility = () =>
      controller.setVisible(enabled && document.visibilityState === 'visible')
    const handleChanged = (event: Event) => {
      const scope: unknown = (event as CustomEvent<unknown>).detail
      if (!scope || scope === sessionId) void controller.refresh()
    }
    controller.start(enabled && document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('focus', handleVisibility)
    window.addEventListener('online', handleVisibility)
    window.addEventListener(GRAPH_CHANGED, handleChanged)
    return () => {
      controller.stop()
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('focus', handleVisibility)
      window.removeEventListener('online', handleVisibility)
      window.removeEventListener(GRAPH_CHANGED, handleChanged)
    }
  }, [controller, enabled, sessionId])
  useEffect(() => {
    void controller.refresh()
  }, [controller, refreshKey])
  return { ...state, handleRefresh: controller.refresh, handleRetry: controller.retry }
}
