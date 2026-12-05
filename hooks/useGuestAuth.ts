'use client'
import { useEffect, useState } from 'react'
import { z } from 'zod'

const userResponseSchema = z.object({
  data: z.object({ id: z.string(), name: z.string().nullable() }),
})
type GuestUser = z.infer<typeof userResponseSchema>['data']

export function useGuestAuth() {
  const [user, setUser] = useState<GuestUser | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [authError, setAuthError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const response = await fetch('/api/me', { cache: 'no-store', signal: controller.signal })
        if (response.status === 401) return
        if (!response.ok) throw new Error('Session unavailable')
        const parsed = userResponseSchema.parse(await response.json())
        if (!controller.signal.aborted) setUser(parsed.data)
      } catch {
        if (!controller.signal.aborted)
          setAuthError('로그인 상태를 확인하지 못했어요. 새로고침해 주세요.')
      } finally {
        if (!controller.signal.aborted) setAuthReady(true)
      }
    }
    void load()
    return () => controller.abort()
  }, [])
  return { user, authReady, authError }
}
