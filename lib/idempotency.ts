import { createHash } from 'crypto'
import { Prisma } from '@prisma/client'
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

// 원자적 선점: 같은 키가 이미 있으면 false 반환 (경합 패배)
// upsert 대신 create를 써서 동시 최초 요청 경합을 DB 레벨에서 방지
export async function reserveIdempotencyKey(params: {
  userId: string
  method: string
  path: string
  key: string
  bodyHash: string
  resourceRef?: unknown
}): Promise<boolean> {
  const expiresAt = new Date(Date.now() + IDEMPOTENCY_TTL_MS)
  try {
    await prisma.idempotencyKey.create({
      data: {
        userId: params.userId,
        method: params.method,
        path: params.path,
        key: params.key,
        bodyHash: params.bodyHash,
        resourceRef: params.resourceRef !== undefined && params.resourceRef !== null
          ? (params.resourceRef as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        expiresAt,
      },
    })
    return true
  } catch (err: unknown) {
    // P2002: unique constraint — 다른 요청이 먼저 선점
    if ((err as { code?: string })?.code === 'P2002') return false
    throw err
  }
}
