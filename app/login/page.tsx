import LoginScreen from '@/components/guest/LoginScreen'

type LoginPageProps = { searchParams: Promise<{ intent?: string; returnTo?: string }> }
export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { intent } = await searchParams
  // Only '/' is supported as a return destination in phase 1.
  return <LoginScreen isSend={intent === 'send'} />
}
