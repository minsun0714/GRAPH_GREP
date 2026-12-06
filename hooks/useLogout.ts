'use client'
import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { signOut } from 'next-auth/react'

type UseLogoutOptions = { userId: string; onSignedOut: () => void }
export function useLogout({ userId, onSignedOut }: UseLogoutOptions) {
  const client = useQueryClient()
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const pending = useRef(false)
  async function handleLogout() {
    if (pending.current) return
    pending.current = true
    setIsSigningOut(true)
    setLogoutError('')
    try {
      await signOut({ redirect: false, redirectTo: '/' })
      const response = await fetch('/api/me', { cache: 'no-store' })
      if (response.status !== 401) throw new Error('Sign-out not confirmed')
      onSignedOut()
      await client.cancelQueries()
      client.clear()
      // Remove this account's tab-local questions/recovery records after server sign-out.
      try {
        const prefix = `graphgrep:chat:${userId}:`
        for (let index = sessionStorage.length - 1; index >= 0; index--) {
          const key = sessionStorage.key(index)
          if (
            key?.startsWith(prefix) ||
            key?.startsWith('wiki-job:') ||
            key?.startsWith('graphgrep:graph-return:') ||
            key === `graphgrep:wiki-jobs:${userId}` ||
            key === `graphgrep:wiki-unread:${userId}` ||
            key === `graphgrep:wiki-batches:${userId}` ||
            key === 'graphgrep:guest-draft:v1'
          )
            sessionStorage.removeItem(key)
        }
      } catch {
        /* Storage can be disabled; server sign-out must still finish. */
      }
      // A full navigation also discards the authenticated layout and router cache.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Explicitly discard authenticated router history/cache on sign-out.
      window.location.assign('/')
    } catch {
      setLogoutError('로그아웃하지 못했어요. 연결을 확인하고 다시 시도해 주세요.')
      pending.current = false
      setIsSigningOut(false)
    }
  }
  return { isSigningOut, logoutError, handleLogout }
}
