import { createHash } from 'crypto'
import { prisma } from '@/lib/db'

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000

export function hashBody(body: unknown): string {
  return createHash('sha256').update(JSON.stringify(body)).digest('hex')
}

export type IdempotencyResult =
  { status: 'new' } | { status: 'replay'; resourceRef: unknown } | { status: 'conflict' }

export async function checkIdempotency(params: {
  userId: string
  method: string
  path: string
  key: string
  bodyHash: string
}): Promise<IdempotencyResult> {
  const existing = await prisma.idempotencyKey.findUnique({
    where: {
      userId_method_path_key: {
        userId: params.userId,
        method: params.method,
        path: params.path,
        key: params.key,
      },
    },
  })

  if (!existing) return { status: 'new' }
  if (existing.bodyHash !== params.bodyHash) return { status: 'conflict' }
  return { status: 'replay', resourceRef: existing.resourceRef }
}

export async function storeIdempotencyResult(params: {
  userId: string
  method: string
  path: string
  key: string
  bodyHash: string
  resourceRef: unknown
}): Promise<void> {
  const expiresAt = new Date(Date.now() + IDEMPOTENCY_TTL_MS)
  await prisma.idempotencyKey.upsert({
    where: {
      userId_method_path_key: {
        userId: params.userId,
        method: params.method,
        path: params.path,
        key: params.key,
      },
    },
    create: {
      userId: params.userId,
      method: params.method,
      path: params.path,
      key: params.key,
      bodyHash: params.bodyHash,
      resourceRef: params.resourceRef as object,
      expiresAt,
    },
    update: {
      resourceRef: params.resourceRef as object,
      expiresAt,
    },
  })
}

export function getIdempotencyKey(req: Request): string | null {
  return req.headers.get('idempotency-key')
}
