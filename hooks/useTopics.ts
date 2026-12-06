'use client'
import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { usePathname, useSearchParams } from 'next/navigation'
import { z } from 'zod'
import { topicSchema } from '@/lib/tags/model'

const schema = z.object({
  data: z.array(topicSchema),
  pending: z.number(),
  remaining: z.number(),
  ready: z.number(),
})
export function useTopics() {
  const client = useQueryClient()
  const lock = useRef(false)
  const previous = useRef('')
  const result = useQuery({
    queryKey: ['topics'],
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/tags', { signal, cache: 'no-store' })
      if (!response.ok) throw new Error('태그를 불러오지 못했어요.')
      return schema.parse(await response.json())
    },
    retry: false,
    refetchInterval: (query) =>
      !query.state.error && (query.state.data?.pending || query.state.data?.remaining)
        ? 3000
        : false,
  })
  useEffect(() => {
    const next = JSON.stringify(result.data?.data ?? [])
    if (previous.current && next !== previous.current) {
      void client.invalidateQueries({ queryKey: ['graphs'] })
      void client.invalidateQueries({ queryKey: ['wiki-list'] })
      void client.invalidateQueries({ queryKey: ['wiki'] })
    }
    previous.current = next
    if (!result.data?.ready || result.data.pending || lock.current) return
    lock.current = true
    void fetch('/api/tags/classify', { method: 'POST' })
      .then(async (response) => {
        if (response.ok && (await response.json()).accepted > 0)
          return client.invalidateQueries({ queryKey: ['topics'] })
      })
      .catch(() => {})
      .finally(() => {
        lock.current = false
      })
  }, [result.dataUpdatedAt, result.data, client])
  return result
}
export function useTopicFilter() {
  const params = useSearchParams()
  const pathname = usePathname()
  const tag = params.get('tag') ?? ''
  const [state, setState] = useState({ url: tag, value: tag })
  if (state.url !== tag) setState({ url: tag, value: tag })
  const selected = state.url === tag ? state.value : tag
  function select(value: string) {
    setState({ url: tag, value })
    const next = new URLSearchParams(window.location.search)
    if (value) next.set('tag', value)
    else next.delete('tag')
    window.history.pushState(null, '', `${pathname}${next.size ? `?${next}` : ''}`)
  }
  return { tag, selected, select }
}
