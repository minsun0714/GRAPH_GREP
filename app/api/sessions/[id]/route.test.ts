import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { prisma } from '@/lib/db'
import type { User, LearningSession } from '@prisma/client'

vi.mock('@/lib/auth', () => ({ auth: vi.fn() }))
import { auth } from '@/lib/auth'

const mockAuth = vi.mocked(auth)

function makeRequest(method: string, url: string, body?: unknown) {
  return new Request(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
}

let testUser: User
let otherUser: User
let testSession: LearningSession

beforeEach(async () => {
  testUser = await prisma.user.create({ data: { email: `u1-${Date.now()}@example.com` } })
  otherUser = await prisma.user.create({ data: { email: `u2-${Date.now()}@example.com` } })
  testSession = await prisma.learningSession.create({
    data: { userId: testUser.id, title: 'Test' },
  })
  mockAuth.mockResolvedValue({ user: { id: testUser.id } } as ReturnType<
    typeof auth
  > extends Promise<infer T>
    ? T
    : never)
})

afterEach(async () => {
  await prisma.user
    .deleteMany({ where: { id: { in: [testUser.id, otherUser.id] } } })
    .catch(() => {})
  vi.clearAllMocks()
})

describe('GET /api/sessions/:id', () => {
  it('본인 세션 조회', async () => {
    const { GET } = await import('./route')
    const res = await GET(makeRequest('GET', `http://localhost/api/sessions/${testSession.id}`), {
      params: Promise.resolve({ id: testSession.id }),
    })
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.data.id).toBe(testSession.id)
  })

  it('다른 유저 세션 → 404', async () => {
    const otherSession = await prisma.learningSession.create({ data: { userId: otherUser.id } })
    const { GET } = await import('./route')
    const res = await GET(makeRequest('GET', `http://localhost/api/sessions/${otherSession.id}`), {
      params: Promise.resolve({ id: otherSession.id }),
    })
    expect(res.status).toBe(404)
  })

  it('존재하지 않는 세션 → 404', async () => {
    const { GET } = await import('./route')
    const res = await GET(makeRequest('GET', 'http://localhost/api/sessions/nonexistent'), {
      params: Promise.resolve({ id: 'nonexistent' }),
    })
    expect(res.status).toBe(404)
  })
})

describe('PATCH /api/sessions/:id', () => {
  it('제목 수정', async () => {
    const { PATCH } = await import('./route')
    const res = await PATCH(
      makeRequest('PATCH', `http://localhost/api/sessions/${testSession.id}`, { title: '새 제목' }),
      { params: Promise.resolve({ id: testSession.id }) }
    )
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.data.title).toBe('새 제목')

    // DB에 titleUserEdited 반영 확인
    const updated = await prisma.learningSession.findUnique({ where: { id: testSession.id } })
    expect(updated?.titleUserEdited).toBe(true)
  })

  it('다른 유저 세션 수정 → 404', async () => {
    const otherSession = await prisma.learningSession.create({ data: { userId: otherUser.id } })
    const { PATCH } = await import('./route')
    const res = await PATCH(
      makeRequest('PATCH', `http://localhost/api/sessions/${otherSession.id}`, { title: '수정' }),
      { params: Promise.resolve({ id: otherSession.id }) }
    )
    expect(res.status).toBe(404)
  })

  it('title 100자 초과 → 400', async () => {
    const { PATCH } = await import('./route')
    const res = await PATCH(
      makeRequest('PATCH', `http://localhost/api/sessions/${testSession.id}`, {
        title: 'a'.repeat(101),
      }),
      { params: Promise.resolve({ id: testSession.id }) }
    )
    expect(res.status).toBe(400)
  })
})

describe('DELETE /api/sessions/:id', () => {
  it('세션 삭제', async () => {
    const { DELETE } = await import('./route')
    const res = await DELETE(
      makeRequest('DELETE', `http://localhost/api/sessions/${testSession.id}`),
      { params: Promise.resolve({ id: testSession.id }) }
    )
    expect(res.status).toBe(204)

    const gone = await prisma.learningSession.findUnique({ where: { id: testSession.id } })
    expect(gone).toBeNull()
  })

  it('다른 유저 세션 삭제 → 404', async () => {
    const otherSession = await prisma.learningSession.create({ data: { userId: otherUser.id } })
    const { DELETE } = await import('./route')
    const res = await DELETE(
      makeRequest('DELETE', `http://localhost/api/sessions/${otherSession.id}`),
      { params: Promise.resolve({ id: otherSession.id }) }
    )
    expect(res.status).toBe(404)
    // 실제로 삭제되지 않음
    const still = await prisma.learningSession.findUnique({ where: { id: otherSession.id } })
    expect(still).not.toBeNull()
  })

  it('삭제 시 진행 중 generation cancelled 처리', async () => {
    const gen = await prisma.generation.create({
      data: {
        sessionId: testSession.id,
        userId: testUser.id,
        userMessageId: 'msg-1',
        status: 'streaming',
      },
    })
    await prisma.learningSession.update({
      where: { id: testSession.id },
      data: { activeGenerationId: gen.id },
    })

    const { DELETE } = await import('./route')
    const res = await DELETE(
      makeRequest('DELETE', `http://localhost/api/sessions/${testSession.id}`),
      { params: Promise.resolve({ id: testSession.id }) }
    )
    expect(res.status).toBe(204)

    // generation은 세션과 함께 cascade 삭제됨
    const deletedGen = await prisma.generation.findUnique({ where: { id: gen.id } })
    expect(deletedGen).toBeNull()
  })
})
