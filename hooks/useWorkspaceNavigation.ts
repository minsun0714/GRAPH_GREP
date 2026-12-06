'use client'
import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
export function useWorkspaceNavigation() {
  const pathname = usePathname()
  const client = useQueryClient()
  const isChat = pathname === '/chat' || pathname.startsWith('/chat/')
  useEffect(() => {
    if (isChat) client.setQueryData(['last-chat-path'], pathname)
  }, [client, isChat, pathname])
  return {
    pathname,
    chatHref: isChat ? pathname : (client.getQueryData<string>(['last-chat-path']) ?? '/chat'),
  }
}
