import { QueryClient } from '@tanstack/react-query'

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        retry: (count, error) => {
          if ('status' in error && typeof error.status === 'number' && error.status < 500)
            return false
          return count < 2
        },
      },
      mutations: { retry: false },
    },
  })
}
export const queryKeys = {
  sessions: ['sessions'] as const,
  session: (id: string) => ['session', id] as const,
  messages: (id: string, cursor?: string) => ['session', id, 'messages', cursor ?? null] as const,
  generation: (id: string) => ['generation', id] as const,
  graphs: ['graphs'] as const,
  globalGraph: (query: string, tag = '') => ['graphs', 'global', query, tag] as const,
  graph: (id: string) => ['graphs', id] as const,
  concepts: ['concepts'] as const,
  concept: (id: string, sessionId: string) => ['concepts', id, sessionId] as const,
  draft: ['draft'] as const,
  guestDraft: ['guest-draft'] as const,
  me: ['me'] as const,
}
