import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'
import { prisma } from '@/lib/db'

// IPv6 privacy addresses in the same /64 share a budget. Mapped IPv4 uses IPv4's key.
export function normalizeClientIp(ip: string): string {
  const version = isIP(ip)
  if (version === 4) return ip
  if (version !== 6) throw new Error('Invalid client address')
  const canonical = new URL(`http://[${ip}]/`).hostname.slice(1, -1)
  const [left, right] = canonical.split('::')
  const head = left ? left.split(':') : []
  const tail = right ? right.split(':') : []
  const groups =
    right !== undefined
      ? [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail]
      : head
  const values = groups.map((part) => parseInt(part, 16))
  if (values.slice(0, 5).every((value) => value === 0) && values[5] === 65535)
    return [values[6] >> 8, values[6] & 255, values[7] >> 8, values[7] & 255].join('.')
  return `${values
    .slice(0, 4)
    .map((value) => value.toString(16))
    .join(':')}::/64`
}

export function draftRateLimitKey(req: Request): string {
  let ip: string
  if (process.env.VERCEL === '1') {
    // Only Vercel's overwritten single-address header is trusted, never arbitrary XFF.
    ip = normalizeClientIp(req.headers.get('x-vercel-forwarded-for') ?? '')
  } else if (
    process.env.NODE_ENV !== 'production' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(new URL(req.url).hostname)
  ) {
    ip = 'local-development'
  } else {
    throw new Error('Trusted client address provider is not configured')
  }
  const secret = process.env.RATE_LIMIT_SECRET || process.env.AUTH_SECRET
  if (!secret || secret.length < 32) throw new Error('Rate limit secret is not configured')
  return createHmac('sha256', secret).update(`draft-post:${ip}`).digest('hex')
}

class LimitExceeded extends Error {
  constructor(public retryAfter: number) {
    super('Rate limit exceeded')
  }
}

/** Fixed windows: 10/minute and 100/hour. Each accepted attempt consumes both atomically. */
export async function consumeDraftLimit(
  key: string
): Promise<{ allowed: boolean; retryAfter: number }> {
  try {
    await prisma.$transaction(
      async (tx) => {
        const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT transaction_timestamp() AS now`
        for (const [seconds, limit] of [
          [60, 10],
          [3600, 100],
        ]) {
          const start = Math.floor(now.getTime() / (seconds * 1000)) * seconds * 1000
          const windowStart = new Date(start)
          const expiresAt = new Date(start + seconds * 1000)
          const rows = await tx.$queryRaw<{ count: number }[]>`
          INSERT INTO "RequestLimit" ("key", "windowSeconds", "windowStart", "count", "expiresAt")
          VALUES (${key}, ${seconds}, ${windowStart}, 1, ${expiresAt})
          ON CONFLICT ("key", "windowSeconds", "windowStart") DO UPDATE
          SET "count" = "RequestLimit"."count" + 1
          WHERE "RequestLimit"."count" < ${limit}
          RETURNING "count"`
          if (!rows.length)
            throw new LimitExceeded(
              Math.max(1, Math.ceil((expiresAt.getTime() - now.getTime()) / 1000))
            )
        }
      },
      { maxWait: 2000, timeout: 5000 }
    )
    return { allowed: true, retryAfter: 0 }
  } catch (error) {
    if (error instanceof LimitExceeded) return { allowed: false, retryAfter: error.retryAfter }
    throw error
  }
}
