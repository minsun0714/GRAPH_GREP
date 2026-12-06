'use client'
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query'
import { apiAdapter, errorMessage } from './chat/apiAdapter'
import type { Session } from '@/types/api'
import type { ChatAdapter, Page } from './chat/contracts'
import { queryKeys } from '@/lib/query/client'

export function useSessions(adapter: ChatAdapter = apiAdapter) {
  const client = useQueryClient()
  const query = useInfiniteQuery({
    queryKey: queryKeys.sessions,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => adapter.sessions(pageParam, signal),
    getNextPageParam: (last) => last.page.nextCursor ?? undefined,
  })
  const rename = useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) => adapter.rename(id, title.trim()),
    onSuccess: async (session) => {
      await client.cancelQueries({ queryKey: queryKeys.sessions })
      client.setQueryData<InfiniteData<Page<Session>>>(
        queryKeys.sessions,
        (data) =>
          data && {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              data: page.data.map((item) => (item.id === session.id ? session : item)),
            })),
          }
      )
      client.setQueryData(queryKeys.session(session.id), session)
      await client.invalidateQueries({ queryKey: queryKeys.sessions })
    },
  })
  const remove = useMutation({
    mutationFn: (id: string) => adapter.remove(id),
    onSuccess: async (_, id) => {
      await client.cancelQueries({ queryKey: queryKeys.sessions })
      client.setQueryData<InfiniteData<Page<Session>>>(
        queryKeys.sessions,
        (data) =>
          data && {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              data: page.data.filter((item) => item.id !== id),
            })),
          }
      )
      await client.cancelQueries({ queryKey: queryKeys.session(id) })
      client.removeQueries({ queryKey: queryKeys.session(id) })
      client.removeQueries({ queryKey: queryKeys.graph(id) })
      await client.invalidateQueries({ queryKey: queryKeys.sessions })
    },
  })
  const sessions = [
    ...new Map(
      (query.data?.pages.flatMap((page) => page.data) ?? []).map((session) => [session.id, session])
    ).values(),
  ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id))
  return {
    sessions,
    loading: query.isPending || query.isFetchingNextPage,
    error: query.error ? errorMessage(query.error) : '',
    cursor: query.data?.pages.at(-1)?.page.nextCursor ?? null,
    refresh: async () => {
      await query.refetch()
    },
    loadMore: async () => {
      if (query.hasNextPage && !query.isFetching) await query.fetchNextPage()
    },
    rename: (id: string, title: string) => rename.mutateAsync({ id, title }),
    remove: (id: string) => remove.mutateAsync(id),
  }
}
