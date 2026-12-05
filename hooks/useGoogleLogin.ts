'use client'
import { useEffect, useRef, useState } from 'react'
import { signIn } from 'next-auth/react'

export function useGoogleLogin(hasOAuthError: boolean, isSend = false, destination?: string) {
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState(
    hasOAuthError
      ? '로그인을 완료하지 못했어요. 취소했거나 연결에 문제가 있을 수 있어요. 질문은 유지되니 다시 시도해 주세요.'
      : ''
  )
  const pending = useRef(false)
  useEffect(() => {
    function handlePageShow() {
      pending.current = false
      setIsPending(false)
    }
    window.addEventListener('pageshow', handlePageShow)
    return () => window.removeEventListener('pageshow', handlePageShow)
  }, [])
  async function handleGoogleLogin() {
    if (pending.current) return
    pending.current = true
    setIsPending(true)
    setError('')
    try {
      await signIn('google', {
        redirectTo: destination ?? `/chat?handoff=${isSend ? 'send' : 'restore'}`,
      })
    } catch {
      setError('Google 로그인에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.')
      pending.current = false
      setIsPending(false)
    }
  }
  return { isPending, error, handleGoogleLogin }
}
