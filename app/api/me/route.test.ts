import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { prisma } from '@/lib/db'
import type { User } from '@prisma/client'

// --- Auth.js mock ---
const mockAuth = vi.fn()
vi.mock('@/lib/auth', () => ({ auth: mockAuth }))

// --- next/headers mock ---
const mockJar = new Map<string, string>()
vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) => {
      const val = mockJar.get(name)
      return val !== undefined ? { name, value: val } : undefined
    },
    set: (name: string, value: string) => {
      mockJar.set(name, value)
    },
    delete: (name: string) => {
      mockJar.delete(name)
    },
  })),
}))

const { GET, DELETE } = await import('./route')

function makeReq(method: string, originOverride?: string) {
  return new Request('http://localhost:3000/api/me', {
    method,
    headers: { Origin: originOverride ?? 'http://localhost:3000' },
  })
}

let testUser: User

beforeEach(async () => {
  mockJar.clear()
  mockAuth.mockReset()

  testUser = await prisma.user.create({
    data: {
      email: `test-${Date.now()}@example.com`,
      name: 'Test User',
      image: null,
    },
  })
})

afterEach(async () => {
  // 탈퇴 테스트에서 이미 삭제됐을 수 있으므로 조건부로 정리
  const exists = await prisma.user.findUnique({ where: { id: testUser.id } })
  if (exists) {
    await prisma.user.delete({ where: { id: testUser.id } })
  }
})

describe('GET /api/me', () => {
  it('인증된 사용자 — 200과 사용자 정보 반환', async () => {
    mockAuth.mockResolvedValue({ user: { id: testUser.id, name: testUser.name, image: null } })

    const res = await GET()
    expect(res.status).toBe(200)

    const body = (await res.json()) as { data: { id: string; name: string | null } }
    expect(body.data.id).toBe(testUser.id)
    expect(body.data.name).toBe('Test User')
  })

  it('미인증 — 401', async () => {
    mockAuth.mockResolvedValue(null)

    const res = await GET()
    expect(res.status).toBe(401)
    const body = (await res.json()) as { code: string }
    expect(body.code).toBe('UNAUTHENTICATED')
  })
})

describe('DELETE /api/me', () => {
  it('탈퇴 성공 — 204, 사용자 DB 삭제', async () => {
    mockAuth.mockResolvedValue({ user: { id: testUser.id } })

    const res = await DELETE(makeReq('DELETE'))
    expect(res.status).toBe(204)

    const deleted = await prisma.user.findUnique({ where: { id: testUser.id } })
    expect(deleted).toBeNull()
  })

  it('탈퇴 시 귀속된 초안 삭제 (Cascade)', async () => {
    // 사용자에게 귀속된 초안 생성
    const draft = await prisma.draft.create({
      data: {
        question: '__test__me__draft',
        intent: 'send',
        tokenHash: 'd'.repeat(64),
        expiresAt: new Date(Date.now() + 86400_000),
        userId: testUser.id,
      },
    })

    mockAuth.mockResolvedValue({ user: { id: testUser.id } })
    const res = await DELETE(makeReq('DELETE'))
    expect(res.status).toBe(204)

    // 귀속 초안도 삭제됐는지 확인
    const deletedDraft = await prisma.draft.findUnique({ where: { id: draft.id } })
    expect(deletedDraft).toBeNull()
  })

  it('미인증 — 401', async () => {
    mockAuth.mockResolvedValue(null)

    const res = await DELETE(makeReq('DELETE'))
    expect(res.status).toBe(401)
  })

  it('Origin 불일치 → 400', async () => {
    mockAuth.mockResolvedValue({ user: { id: testUser.id } })

    const res = await DELETE(makeReq('DELETE', 'http://evil.com'))
    expect(res.status).toBe(400)
  })

  it('Origin 없음 → 400', async () => {
    const req = new Request('http://localhost:3000/api/me', { method: 'DELETE' })
    const res = await DELETE(req)
    expect(res.status).toBe(400)
  })
})
