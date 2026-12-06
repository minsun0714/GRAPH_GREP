'use client'
import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { queryKeys } from '@/lib/query/client'

const userResponseSchema = z.object({
  data: z.object({ id: z.string(), name: z.string().nullable() }),
})
export function useGuestAuth() {
  const query = useQuery({
    queryKey: queryKeys.me,
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/me', { cache: 'no-store', signal })
      if (response.status === 401) return null
      if (!response.ok) throw new Error('Session unavailable')
      return userResponseSchema.parse(await response.json()).data
    },
  })
  return {
    user: query.data ?? null,
    authReady: !query.isPending,
    authError: query.error ? '로그인 상태를 확인하지 못했어요. 새로고침해 주세요.' : '',
  }
}
