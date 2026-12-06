import type { ReactNode } from 'react'
import { auth } from '@/lib/auth'
import { io } from 'next/cache'
import { redirect } from 'next/navigation'
import QueryProvider from '@/components/ui/QueryProvider'
import ChatWorkspace from '@/components/chat/ChatWorkspace'

export const instant = false
export default async function AppLayout({ children }: { children: ReactNode }) {
  await io()
  const session = await auth()
  if (!session?.user?.id) redirect('/login')
  return (
    <QueryProvider key={session.user.id}>
      <ChatWorkspace
        key={session.user.id}
        userId={session.user.id}
        name={session.user.name ?? '학습자'}
        image={session.user.image ?? undefined}
      >
        {children}
      </ChatWorkspace>
    </QueryProvider>
  )
}
