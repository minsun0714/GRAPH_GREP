'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Session } from '@/types/api'
import { apiAdapter, errorMessage } from './chat/apiAdapter'
import type { ChatAdapter } from './chat/contracts'

const sorted = (items: Session[]) =>
  [...new Map(items.map((item) => [item.id, item])).values()].sort(
    (a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id)
  )
export function useSessions(adapter: ChatAdapter = apiAdapter) {
  const [sessions, setSessions] = useState<Session[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const flight = useRef(false)
  const mounted = useRef(true)
  const version = useRef(0)
  const refresh = useCallback(async () => {
    const current = ++version.current
    try {
      const page = await adapter.sessions()
      if (!mounted.current || current !== version.current) return
      setSessions(page.data)
      setCursor(page.page.nextCursor)
      setError('')
    } catch (error) {
      if (mounted.current) setError(errorMessage(error))
    } finally {
      if (mounted.current && current === version.current) setLoading(false)
    }
  }, [adapter])
  useEffect(() => {
    mounted.current = true
    // Initial synchronization with an external API; not derived React state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh()
    const handleRefresh = () => {
      void refresh()
    }
    window.addEventListener('graphgrep:sessions-changed', handleRefresh)
    window.addEventListener('focus', handleRefresh)
    return () => {
      mounted.current = false
      window.removeEventListener('graphgrep:sessions-changed', handleRefresh)
      window.removeEventListener('focus', handleRefresh)
    }
  }, [refresh])
  async function loadMore() {
    if (!cursor || flight.current || loading) return
    flight.current = true
    setLoading(true)
    const current = version.current
    try {
      const page = await adapter.sessions(cursor)
      if (mounted.current && current === version.current) {
        setSessions((items) => sorted([...items, ...page.data]))
        setCursor(page.page.nextCursor)
        setError('')
      }
    } catch (error) {
      setError(errorMessage(error))
    } finally {
      flight.current = false
      if (mounted.current) setLoading(false)
    }
  }
  async function rename(id: string, title: string) {
    const session = await adapter.rename(id, title.trim())
    setSessions((items) => sorted([...items.filter((item) => item.id !== id), session]))
    return session
  }
  async function remove(id: string) {
    await adapter.remove(id)
    setSessions((items) => items.filter((item) => item.id !== id))
    void refresh()
  }
  return { sessions, loading, error, cursor, refresh, loadMore, rename, remove }
}
