import type { WikiSelection } from './contracts'

/** Only local learning destinations are accepted, including their supported query keys. */
export function safeWorkspacePath(value: string | null | undefined): string | null {
  if (
    !value ||
    !/^\/(?:chat(?:\/[A-Za-z0-9_-]+)?|graph|wiki(?:\/[A-Za-z0-9_-]+)?)(?:\?|$)/.test(value)
  )
    return null
  try {
    const url = new URL(value, 'https://workspace.invalid')
    if (url.origin !== 'https://workspace.invalid' || url.hash) return null
    if (!/^\/(?:chat(?:\/[A-Za-z0-9_-]+)?|graph|wiki(?:\/[A-Za-z0-9_-]+)?)$/.test(url.pathname))
      return null
    const allowed = new Set([
      'q',
      'sessionId',
      'from',
      'sourceSessionId',
      'messageId',
      'graph',
      'tag',
    ])
    if ([...url.searchParams.keys()].some((key) => !allowed.has(key))) return null
    return `${url.pathname}${url.search}`
  } catch {
    return null
  }
}
export function wikiHref(selection: WikiSelection, from?: string): string {
  const query = new URLSearchParams()
  if (selection.sessionId) query.set('sessionId', selection.sessionId)
  const origin = safeWorkspacePath(from)
  if (origin) query.set('from', origin)
  const suffix = query.toString()
  return `/wiki/${encodeURIComponent(selection.conceptId)}${suffix ? `?${suffix}` : ''}`
}
