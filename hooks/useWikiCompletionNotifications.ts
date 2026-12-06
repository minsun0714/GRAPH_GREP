'use client'
import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { useToast } from '@/components/ui/Toast'
import { readStored, writeStored } from './chat/storage'
import type { WikiCompletion } from './wiki/completions'

export function useUnreadWikis() {
  return useQuery<string[]>({
    queryKey: ['wiki-unread'],
    queryFn: async () => [],
    initialData: [],
    staleTime: Infinity,
  })
}

export function useWikiCompletionNotifications(userId: string) {
  const client = useQueryClient()
  const pathname = usePathname()
  const router = useRouter()
  const { show } = useToast()
  const unread = useUnreadWikis()
  const queue = useQuery<WikiCompletion[]>({
    queryKey: ['wiki-completions'],
    queryFn: async () => [],
    initialData: [],
    staleTime: Infinity,
  })
  useEffect(() => {
    const key = `graphgrep:wiki-unread:${userId}`
    const stored = readStored(key, z.array(z.string())) ?? []
    client.setQueryData<string[]>(['wiki-unread'], (current) => [
      ...new Set([...stored, ...(current ?? [])]),
    ])
    return client.getQueryCache().subscribe((event) => {
      if (event.query.queryKey[0] === 'wiki-unread') writeStored(key, event.query.state.data)
    })
  }, [client, userId])
  useEffect(() => {
    const reading = pathname.startsWith('/wiki/') ? decodeURIComponent(pathname.slice(6)) : ''
    if (reading && unread.data.includes(reading))
      client.setQueryData<string[]>(['wiki-unread'], (current) =>
        (current ?? []).filter((id) => id !== reading)
      )
    if (!queue.data.length) return
    // Read the live queue so repeated effects never notify twice.
    const pending = client.getQueryData<WikiCompletion[]>(['wiki-completions']) ?? []
    client.setQueryData(['wiki-completions'], [])
    for (const batch of pending) {
      const unseen = batch.completed.filter((wiki) => wiki.conceptId !== reading)
      client.setQueryData<string[]>(['wiki-unread'], (current) => [
        ...new Set([...(current ?? []), ...unseen.map((wiki) => wiki.conceptId)]),
      ])
      if (!unseen.length && !batch.failedCount) continue
      const message = batch.failedCount
        ? batch.completed.length
          ? `위키 ${batch.completed.length}개를 정리했어요. ${batch.failedCount}개는 완성하지 못했어요.`
          : `위키 ${batch.failedCount}개를 완성하지 못했어요.`
        : unseen.length === 1
          ? `${unseen[0].title} 위키를 정리했어요.`
          : `위키 ${unseen.length}개를 정리했어요.`
      show(
        message,
        batch.failedCount ? 'error' : 'info',
        unseen.length
          ? {
              label: '보기',
              onClick: () => {
                if (unseen.length === 1)
                  router.push(`/wiki/${encodeURIComponent(unseen[0].conceptId)}`)
                else {
                  try {
                    localStorage.removeItem(`wiki-library:${userId}:last`)
                  } catch {
                    /* Optional storage. */
                  }
                  router.push('/wiki')
                }
              },
            }
          : undefined
      )
    }
  }, [client, pathname, queue.data, unread.data, show, router, userId])
}
