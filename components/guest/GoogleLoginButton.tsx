'use client'
import Button from '@/components/ui/Button'
import { useGoogleLogin } from '@/hooks/useGoogleLogin'

type GoogleLoginButtonProps = { hasOAuthError: boolean }
export default function GoogleLoginButton({ hasOAuthError }: GoogleLoginButtonProps) {
  const { isPending, error, handleGoogleLogin } = useGoogleLogin(hasOAuthError)
  return (
    <div>
      {error && (
        <p role="alert" className="mb-4 text-sm leading-6 text-red-700">
          {error}
        </p>
      )}
      <Button
        disabled={isPending}
        onClick={handleGoogleLogin}
        className="min-h-12 w-full"
        aria-describedby="auth-notice"
      >
        {isPending ? 'Google로 이동 중…' : 'Google로 계속하기'}
      </Button>
    </div>
  )
}
