'use client'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { apiAdapter } from './chat/apiAdapter'
import type { Source } from '@/types/api'
export function useWikiSource(source: Source) {
  const query = useInfiniteQuery({
    queryKey: ['wiki-source', source.sessionId],
    staleTime: 0,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => apiAdapter.messages(source.sessionId, pageParam, signal),
    getNextPageParam: (last) => last.page.nextCursor ?? undefined,
    retry: false,
  })
  const messages =
    query.data?.pages
      .slice()
      .reverse()
      .flatMap((page) => page.data) ?? []
  const found = !source.messageId || messages.some((message) => message.id === source.messageId)
  const { hasNextPage, isFetching, isError, fetchNextPage } = query
  useEffect(() => {
    if (!found && hasNextPage && !isFetching && !isError) void fetchNextPage()
  }, [found, hasNextPage, isFetching, isError, fetchNextPage])
  return { ...query, messages, found }
}
