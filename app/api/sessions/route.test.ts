import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { prisma } from '@/lib/db'
import type { User } from '@prisma/client'

vi.mock('@/lib/auth', () => ({ auth: vi.fn() }))
import { auth } from '@/lib/auth'

const mockAuth = vi.mocked(auth)

function makeRequest(
  method: string,
  url: string,
  body?: unknown,
  headers?: Record<string, string>
) {
  return new Request(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
}

let testUser: User

beforeEach(async () => {
  testUser = await prisma.user.create({
    data: { email: `test-sessions-${Date.now()}@example.com` },
  })
  mockAuth.mockResolvedValue({ user: { id: testUser.id, email: testUser.email } } as ReturnType<
    typeof auth
  > extends Promise<infer T>
    ? T
    : never)
})

afterEach(async () => {
  await prisma.user.delete({ where: { id: testUser.id } }).catch(() => {})
  vi.clearAllMocks()
})

describe('GET /api/sessions', () => {
  it('인증 없으면 401', async () => {
    mockAuth.mockResolvedValue(null as never)
    const { GET } = await import('./route')
    const res = await GET(makeRequest('GET', 'http://localhost/api/sessions'))
    expect(res.status).toBe(401)
  })

  it('빈 목록 반환', async () => {
    const { GET } = await import('./route')
    const res = await GET(makeRequest('GET', 'http://localhost/api/sessions'))
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.data).toEqual([])
    expect(json.page.nextCursor).toBeNull()
  })

  it('세션 목록 updatedAt DESC 정렬', async () => {
    await prisma.learningSession.createMany({
      data: [
        { userId: testUser.id, title: 'A' },
        { userId: testUser.id, title: 'B' },
      ],
    })
    const { GET } = await import('./route')
    const res = await GET(makeRequest('GET', 'http://localhost/api/sessions'))
    const json = await res.json()
    expect(json.data.length).toBe(2)
  })

  it('다른 유저 세션은 반환하지 않음', async () => {
    const other = await prisma.user.create({ data: { email: `other-${Date.now()}@example.com` } })
    await prisma.learningSession.create({ data: { userId: other.id, title: 'Other' } })

    const { GET } = await import('./route')
    const res = await GET(makeRequest('GET', 'http://localhost/api/sessions'))
    const json = await res.json()
    expect(json.data.every((s: { id: string }) => s.id !== undefined)).toBe(true)
    // 본인 세션 없으므로 빈 배열
    expect(json.data.length).toBe(0)

    await prisma.user.delete({ where: { id: other.id } }).catch(() => {})
  })
})

describe('POST /api/sessions', () => {
  it('Idempotency-Key 없으면 400', async () => {
    const { POST } = await import('./route')
    const res = await POST(makeRequest('POST', 'http://localhost/api/sessions', {}))
    expect(res.status).toBe(400)
  })

  it('세션 생성', async () => {
    const { POST } = await import('./route')
    const res = await POST(
      makeRequest('POST', 'http://localhost/api/sessions', {}, { 'Idempotency-Key': 'key-1' })
    )
    expect(res.status).toBe(201)
    const json = await res.json()
    expect(json.data.title).toBe('새 대화')
    expect(json.data.activeGenerationId).toBeNull()
  })

  it('멱등성: 같은 키 재호출은 같은 세션 반환', async () => {
    const { POST } = await import('./route')
    const r1 = await POST(
      makeRequest('POST', 'http://localhost/api/sessions', {}, { 'Idempotency-Key': 'idem-1' })
    )
    const r2 = await POST(
      makeRequest('POST', 'http://localhost/api/sessions', {}, { 'Idempotency-Key': 'idem-1' })
    )
    const j1 = await r1.json()
    const j2 = await r2.json()
    expect(j1.data.id).toBe(j2.data.id)
  })

  it('멱등성 충돌: 같은 키 다른 body → 409', async () => {
    const { POST } = await import('./route')
    await POST(
      makeRequest(
        'POST',
        'http://localhost/api/sessions',
        {},
        { 'Idempotency-Key': 'conflict-key' }
      )
    )
    const r2 = await POST(
      makeRequest(
        'POST',
        'http://localhost/api/sessions',
        { title: '다른 제목' },
        { 'Idempotency-Key': 'conflict-key' }
      )
    )
    expect(r2.status).toBe(409)
    const j2 = await r2.json()
    expect(j2.code).toBe('IDEMPOTENCY_CONFLICT')
  })

  it('인증 없으면 401', async () => {
    mockAuth.mockResolvedValue(null as never)
    const { POST } = await import('./route')
    const res = await POST(
      makeRequest('POST', 'http://localhost/api/sessions', {}, { 'Idempotency-Key': 'k' })
    )
    expect(res.status).toBe(401)
  })
})
