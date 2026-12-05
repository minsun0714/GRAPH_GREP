import type { ReactNode } from 'react'
import { auth } from '@/lib/auth'
import { io } from 'next/cache'
import { redirect } from 'next/navigation'
import ChatWorkspace from '@/components/chat/ChatWorkspace'

export const instant = false
export default async function AppLayout({ children }: { children: ReactNode }) {
  await io()
  const session = await auth()
  if (!session?.user?.id) redirect('/login')
  return (
    <ChatWorkspace
      key={session.user.id}
      userId={session.user.id}
      name={session.user.name ?? '학습자'}
    >
      {children}
    </ChatWorkspace>
  )
}
