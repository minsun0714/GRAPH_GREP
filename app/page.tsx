import { auth } from '@/lib/auth'
import { io } from 'next/cache'
import { redirect } from 'next/navigation'
import GuestExperience from '@/components/guest/GuestExperience'

export const instant = false
// Route groups do not add a URL segment: a second (app)/page.tsx would conflict with /.
export default async function Home() {
  await io()
  const session = await auth()
  if (session?.user?.id) redirect('/chat')
  return <GuestExperience />
}
