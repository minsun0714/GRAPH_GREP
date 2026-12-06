import { afterEach, describe, expect, it, vi } from 'vitest'
import { wikiApiAdapter, WikiApiError } from './apiAdapter'
import { wikiSchema } from './contracts'
const wiki = {
  id: 'w',
  conceptId: 'c',
  title: 'React',
  updatedAt: '2026-12-06T00:00:00Z',
  revision: 'r',
  sections: [],
  sources: [],
  sourceState: 'none',
  target: { conceptId: 'c', wikiId: 'w', sectionKey: null, reason: 'empty-document' },
}
afterEach(() => vi.unstubAllGlobals())
describe('wiki wire adapter', () => {
  it('uses sessionId and accepts server target without client selection rules', async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ data: wiki }))
    vi.stubGlobal('fetch', fetcher)
    expect(await wikiApiAdapter.read({ conceptId: 'c', sessionId: 's' })).toEqual(wiki)
    expect(fetcher.mock.calls[0][0]).toBe('/api/wiki/c?sessionId=s')
  })
  it('retries deleted session context once without a session', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ code: 'NOT_FOUND' }, { status: 404 }))
      .mockResolvedValueOnce(Response.json({ data: wiki }))
    vi.stubGlobal('fetch', fetcher)
    await wikiApiAdapter.read({ conceptId: 'c', sessionId: 'deleted' })
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      '/api/wiki/c?sessionId=deleted',
      '/api/wiki/c',
    ])
  })
  it('does not reinterpret missing wiki as a deleted session', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(Response.json({ code: 'WIKI_NOT_FOUND' }, { status: 404 }))
    vi.stubGlobal('fetch', fetcher)
    await expect(wikiApiAdapter.read({ conceptId: 'c', sessionId: 's' })).rejects.toMatchObject({
      status: 404,
      code: 'WIKI_NOT_FOUND',
    })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
  it('preserves conflict jobId for existing job recovery', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          Response.json(
            { code: 'GENERATION_IN_PROGRESS', details: { jobId: 'existing' } },
            { status: 409 }
          )
        )
    )
    await expect(
      wikiApiAdapter.generate({ conceptId: 'c', sessionId: 's' }, 'key')
    ).rejects.toMatchObject({ jobId: 'existing' })
  })
  it('handles 204 delete without trying to parse JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })))
    await expect(wikiApiAdapter.remove('c')).resolves.toBeUndefined()
  })
  it('never substitutes fixture data for an unavailable API', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({}, { status: 503 })))
    await expect(wikiApiAdapter.read({ conceptId: 'c' })).rejects.toBeInstanceOf(WikiApiError)
  })
  it('rejects missing source state and unrecognized target reasons', () => {
    expect(wikiSchema.safeParse({ ...wiki, sourceState: undefined }).success).toBe(false)
    expect(
      wikiSchema.safeParse({ ...wiki, target: { ...wiki.target, reason: 'guessed' } }).success
    ).toBe(false)
  })
})
