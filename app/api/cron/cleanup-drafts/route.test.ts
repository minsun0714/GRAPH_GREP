import { afterEach, expect, it, vi } from 'vitest'
const cleanup = vi.hoisted(() => vi.fn())
vi.mock('@/lib/draft-cleanup', () => ({ cleanupExpiredDrafts: cleanup }))
import { GET } from './route'
afterEach(() => {
  vi.unstubAllEnvs()
  cleanup.mockReset()
})
it('requires a configured secret and rejects unauthorized invocations without DB work', async () => {
  vi.stubEnv('CRON_SECRET', '')
  expect((await GET(new Request('http://localhost/api/cron/cleanup-drafts'))).status).toBe(503)
  vi.stubEnv('CRON_SECRET', 'c'.repeat(32))
  expect((await GET(new Request('http://localhost/api/cron/cleanup-drafts'))).status).toBe(401)
  expect(cleanup).not.toHaveBeenCalled()
})
it('runs with the bearer secret and reports failures as 503', async () => {
  const secret = 'c'.repeat(32)
  vi.stubEnv('CRON_SECRET', secret)
  const req = () =>
    new Request('http://localhost/api/cron/cleanup-drafts', {
      headers: { authorization: `Bearer ${secret}` },
    })
  cleanup.mockResolvedValue({ drafts: 2, counters: 3 })
  expect(await (await GET(req())).json()).toEqual({ data: { drafts: 2, counters: 3 } })
  cleanup.mockRejectedValue(new Error('offline'))
  expect((await GET(req())).status).toBe(503)
})
