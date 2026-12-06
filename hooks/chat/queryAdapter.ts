import type { QueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/client'
import type { ChatAdapter } from './contracts'

/** The controller owns stream/recovery state; Query owns persisted API snapshots. */
export function createQueryChatAdapter(client: QueryClient, adapter: ChatAdapter): ChatAdapter {
  return {
    ...adapter,
    session: (id) =>
      client.fetchQuery({
        queryKey: queryKeys.session(id),
        queryFn: ({ signal }) => adapter.session(id, signal),
        staleTime: 0,
      }),
    messages: (id, cursor) =>
      client.fetchQuery({
        queryKey: queryKeys.messages(id, cursor),
        queryFn: ({ signal }) => adapter.messages(id, cursor, signal),
        staleTime: 0,
      }),
    generation: (id) =>
      client.fetchQuery({
        queryKey: queryKeys.generation(id),
        queryFn: ({ signal }) => adapter.generation(id, signal),
        staleTime: 0,
        retry: false,
      }),
    draft: () =>
      client.fetchQuery({
        queryKey: queryKeys.draft,
        queryFn: ({ signal }) => adapter.draft(signal),
        staleTime: 0,
      }),
    cancel: (id) =>
      client
        .getMutationCache()
        .build(client, {
          mutationFn: () => adapter.cancel(id),
          onSuccess: (generation) => {
            client.setQueryData(queryKeys.generation(id), generation)
          },
        })
        .execute(undefined),
    send: (request, onEvent, signal) =>
      client
        .getMutationCache()
        .build(client, {
          mutationFn: () => adapter.send(request, onEvent, signal),
        })
        .execute(undefined),
  }
}
