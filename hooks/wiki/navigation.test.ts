import { describe, expect, it } from 'vitest'
import { safeWorkspacePath, wikiHref } from './navigation'

describe('wiki page navigation', () => {
  it('omits session context for default graph selection', () => {
    expect(wikiHref({ conceptId: 'c1' }, '/graph')).toBe('/wiki/c1?from=%2Fgraph')
  })
  it('preserves only explicitly selected context and origin', () => {
    const url = new URL(
      wikiHref({ conceptId: 'c1', sessionId: 's1' }, '/wiki?q=React'),
      'https://test.invalid'
    )
    expect(url.searchParams.get('sessionId')).toBe('s1')
    expect(url.searchParams.get('from')).toBe('/wiki?q=React')
  })
  it.each([
    'https://evil.invalid',
    '//evil.invalid',
    '/wiki/../api/me',
    '/wiki/c1/extra',
    '/chat?handoff=send',
    '/wiki?redirect=//evil.invalid',
    '/graph#evil',
    'javascript:alert(1)',
    '/wiki/%2e%2e/api',
  ])('rejects unsafe return destination %s', (value) => {
    expect(safeWorkspacePath(value)).toBeNull()
  })
  it.each(['/graph', '/wiki', '/wiki?q=React', '/wiki/c1?sessionId=s1&from=%2Fgraph', '/chat/s1'])(
    'allows internal learning destination %s',
    (value) => {
      expect(safeWorkspacePath(value)).toBe(value)
    }
  )
})
