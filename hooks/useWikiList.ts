'use client'
import { useTopicFilter } from './useTopics'
import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import type { WikiAdapter } from './wiki/contracts'
import { useWikiLibraryContext } from './useWikiLibrary'
export function useWikiList(adapter: WikiAdapter, enabled: boolean) {
  const router = useRouter()
  const { tag } = useTopicFilter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { selectedId } = useWikiLibraryContext()
  const scrollRef = useRef<HTMLDivElement>(null)
  const q = searchParams.get('q') ?? ''
  const [draft, setDraft] = useState({ q, value: q })
  const input = draft.q === q ? draft.value : q
  function setInput(value: string) {
    setDraft({ q, value })
  }
  const headingRef = useRef<HTMLHeadingElement>(null)
  const client = useQueryClient()
  const query = useInfiniteQuery({
    queryKey: ['wiki-list', q, tag],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => adapter.list(q, pageParam, signal, tag),
    getNextPageParam: (page) => page.page.nextCursor ?? undefined,
    enabled,
    retry: false,
  })
  useEffect(() => {
    if (enabled && !selectedId) headingRef.current?.focus({ preventScroll: true })
  }, [enabled, selectedId])
  useEffect(() => {
    const element = scrollRef.current
    if (!element) return
    const key = ['wiki-list-scroll', q, tag]
    element.scrollTop = client.getQueryData<number>(key) ?? 0
    const remember = () => client.setQueryData(key, element.scrollTop)
    element.addEventListener('scroll', remember, { passive: true })
    return () => element.removeEventListener('scroll', remember)
  }, [client, q, tag, query.isPending])
  function handleSearch() {
    if ([...input.trim()].length > 100) return
    const search = new URLSearchParams(searchParams)
    if (input.trim()) search.set('q', input.trim())
    else search.delete('q')
    router.replace(`${pathname}${search.size ? `?${search}` : ''}`, { scroll: false })
    if (q === input.trim()) void query.refetch()
  }
  return {
    query,
    scrollRef,
    selectedId,
    input,
    setInput,
    q,
    tag,
    items: query.data?.pages.flatMap((page) => page.data) ?? [],
    headingRef,
    handleSearch,
  }
}
