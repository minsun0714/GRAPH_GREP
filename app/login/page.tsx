export const instant = false

import { safeWorkspacePath } from '@/hooks/wiki/navigation'
import { auth } from '@/lib/auth'
import { io } from 'next/cache'
import { redirect } from 'next/navigation'
import LoginScreen from '@/components/guest/LoginScreen'

type LoginPageProps = {
  searchParams: Promise<{ intent?: string; returnTo?: string; error?: string }>
}
export default async function LoginPage({ searchParams }: LoginPageProps) {
  await io()
  const session = await auth()
  const { intent, error, returnTo } = await searchParams
  const destination =
    safeWorkspacePath(returnTo) ?? `/chat?handoff=${intent === 'send' ? 'send' : 'restore'}`
  if (session?.user?.id) redirect(destination)
  // Keep the OAuth destination fixed; never trust an external returnTo.
  return (
    <LoginScreen
      isSend={intent === 'send'}
      hasOAuthError={Boolean(error)}
      destination={destination}
    />
  )
}
