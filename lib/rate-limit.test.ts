import { randomUUID } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@/lib/db'
import { consumeDraftLimit, draftRateLimitKey, normalizeClientIp } from './rate-limit'

const keys: string[] = []
function freshKey() {
  const key = `test-limit:${randomUUID()}`
  keys.push(key)
  return key
}
afterEach(async () => {
  vi.unstubAllEnvs()
  await prisma.requestLimit.deleteMany({ where: { key: { in: keys.splice(0) } } })
})

describe('Postgres request limits', () => {
  it('simultaneous requests allow exactly ten and reject without incrementing either counter', async () => {
    const key = freshKey()
    const results = await Promise.all(Array.from({ length: 25 }, () => consumeDraftLimit(key)))
    expect(results.filter((result) => result.allowed)).toHaveLength(10)
    expect(
      results
        .filter((result) => !result.allowed)
        .every((result) => result.retryAfter > 0 && result.retryAfter <= 60)
    ).toBe(true)
    expect(
      (await prisma.requestLimit.findMany({ where: { key } })).map((row) => row.count)
    ).toEqual([10, 10])
    expect((await consumeDraftLimit(freshKey())).allowed).toBe(true)
  })
  it('hour exhaustion rolls back a newly inserted minute counter', async () => {
    const key = freshKey()
    await prisma.$executeRaw`INSERT INTO "RequestLimit" VALUES (${key}, 3600, date_trunc('hour', NOW() AT TIME ZONE 'UTC'), 100, date_trunc('hour', NOW() AT TIME ZONE 'UTC') + interval '1 hour')`
    const result = await consumeDraftLimit(key)
    expect(result.allowed).toBe(false)
    expect(result.retryAfter).toBeGreaterThan(0)
    expect(result.retryAfter).toBeLessThanOrEqual(3600)
    expect(await prisma.requestLimit.count({ where: { key, windowSeconds: 60 } })).toBe(0)
  })
  it('expired windows do not block a fresh budget', async () => {
    const key = freshKey()
    for (const seconds of [60, 3600])
      await prisma.requestLimit.create({
        data: {
          key,
          windowSeconds: seconds,
          windowStart: new Date(0),
          expiresAt: new Date(seconds * 1000),
          count: 100,
        },
      })
    expect((await consumeDraftLimit(key)).allowed).toBe(true)
  })
})

describe('trusted identity', () => {
  it('normalizes IPv6 aliases and groups temporary addresses by /64', () => {
    expect(normalizeClientIp('2001:db8:0:0::1')).toBe(normalizeClientIp('2001:db8::abcd'))
    expect(normalizeClientIp('::ffff:192.0.2.1')).toBe('192.0.2.1')
    expect(() => normalizeClientIp('1.2.3.4, 5.6.7.8')).toThrow()
  })
  it('trusts only the Vercel header and hashes it', () => {
    vi.stubEnv('VERCEL', '1')
    const request = (ip: string) =>
      new Request('https://app.example/api/draft', {
        headers: { 'x-vercel-forwarded-for': ip, 'x-forwarded-for': randomUUID() },
      })
    const key = draftRateLimitKey(request('192.0.2.1'))
    expect(key).toMatch(/^[0-9a-f]{64}$/)
    expect(draftRateLimitKey(request('192.0.2.1'))).toBe(key)
    expect(() =>
      draftRateLimitKey(
        new Request('https://app.example/api/draft', {
          headers: { 'x-forwarded-for': '192.0.2.1' },
        })
      )
    ).toThrow()
  })
  it('production without trusted infrastructure or a secret fails closed', () => {
    vi.stubEnv('VERCEL', '')
    vi.stubEnv('NODE_ENV', 'production')
    expect(() => draftRateLimitKey(new Request('http://localhost/api/draft'))).toThrow()
    vi.stubEnv('VERCEL', '1')
    vi.stubEnv('AUTH_SECRET', '')
    vi.stubEnv('RATE_LIMIT_SECRET', '')
    expect(() =>
      draftRateLimitKey(
        new Request('https://app.example/api/draft', {
          headers: { 'x-vercel-forwarded-for': '192.0.2.1' },
        })
      )
    ).toThrow()
  })
})
