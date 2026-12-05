export const instant = false

import { auth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import LoginScreen from '@/components/guest/LoginScreen'

type LoginPageProps = {
  searchParams: Promise<{ intent?: string; returnTo?: string; error?: string }>
}
export default async function LoginPage({ searchParams }: LoginPageProps) {
  const session = await auth()
  if (session?.user?.id) redirect('/')
  const { intent, error } = await searchParams
  // Keep the OAuth destination fixed; never trust an external returnTo.
  return <LoginScreen isSend={intent === 'send'} hasOAuthError={Boolean(error)} />
}
