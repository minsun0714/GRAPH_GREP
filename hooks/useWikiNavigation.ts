'use client'
import { useQueryClient } from '@tanstack/react-query'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import type { WikiSelection } from './wiki/contracts'
import { safeWorkspacePath, wikiHref } from './wiki/navigation'

export function useWikiNavigation() {
  const client = useQueryClient()
  const router = useRouter()
  const pathname = usePathname()
  const search = useSearchParams()
  const current = `${pathname}${search.size ? `?${search}` : ''}`
  let returnTo = safeWorkspacePath(search.get('from')) ?? '/wiki'
  if (returnTo.split('?')[0] === '/wiki') {
    const filters = new URLSearchParams(returnTo.split('?')[1])
    for (const key of ['q', 'tag']) {
      const value = search.get(key)
      if (value) filters.set(key, value)
      else filters.delete(key)
    }
    returnTo = `/wiki${filters.size ? `?${filters}` : ''}`
  }
  let returnLabel = '위키 목록으로 돌아가기'
  if (returnTo.startsWith('/chat')) returnLabel = '대화로 돌아가기'
  if (returnTo.split('?')[0] === '/graph') returnLabel = '전체 그래프로 돌아가기'
  return {
    current,
    returnTo,
    returnLabel,
    handleOpen: (selection: WikiSelection) => {
      void client.invalidateQueries({ queryKey: ['wiki', selection.conceptId] })
      client.removeQueries({
        queryKey: ['wiki-reading', `${selection.conceptId}:${selection.sessionId ?? ''}`],
      })
      router.push(wikiHref(selection, current), { scroll: false })
    },
    handleList: () => router.push('/wiki', { scroll: false }),
    handleClose: () => router.push(returnTo, { scroll: false }),
  }
}
