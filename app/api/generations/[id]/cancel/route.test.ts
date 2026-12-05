import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { prisma } from '@/lib/db'
import type { User, LearningSession } from '@prisma/client'

vi.mock('@/lib/auth', () => ({ auth: vi.fn() }))
import { auth } from '@/lib/auth'

const mockAuth = vi.mocked(auth)

let testUser: User
let otherUser: User
let testSession: LearningSession

beforeEach(async () => {
  testUser = await prisma.user.create({ data: { email: `cancel-${Date.now()}@example.com` } })
  otherUser = await prisma.user.create({
    data: { email: `cancel-other-${Date.now()}@example.com` },
  })
  testSession = await prisma.learningSession.create({ data: { userId: testUser.id } })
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

describe('POST /api/generations/:id/cancel', () => {
  it('streaming → cancelled', async () => {
    const gen = await prisma.generation.create({
      data: {
        sessionId: testSession.id,
        userId: testUser.id,
        userMessageId: 'msg-s',
        status: 'streaming',
      },
    })
    await prisma.learningSession.update({
      where: { id: testSession.id },
      data: { activeGenerationId: gen.id },
    })

    const { POST } = await import('./route')
    const res = await POST(
      new Request(`http://localhost/api/generations/${gen.id}/cancel`, { method: 'POST' }),
      { params: Promise.resolve({ id: gen.id }) }
    )
    expect(res.status).toBe(200)
    const j = await res.json()
    expect(j.data.status).toBe('cancelled')

    // activeGenerationId 해제 확인
    const ls = await prisma.learningSession.findUnique({ where: { id: testSession.id } })
    expect(ls?.activeGenerationId).toBeNull()
  })

  it('queued → cancelled', async () => {
    const gen = await prisma.generation.create({
      data: {
        sessionId: testSession.id,
        userId: testUser.id,
        userMessageId: 'msg-q',
        status: 'queued',
      },
    })
    const { POST } = await import('./route')
    const res = await POST(
      new Request(`http://localhost/api/generations/${gen.id}/cancel`, { method: 'POST' }),
      { params: Promise.resolve({ id: gen.id }) }
    )
    expect(res.status).toBe(200)
    expect((await res.json()).data.status).toBe('cancelled')
  })

  it('already completed → 현재 상태 반환 (오류 없음)', async () => {
    const gen = await prisma.generation.create({
      data: {
        sessionId: testSession.id,
        userId: testUser.id,
        userMessageId: 'msg-c',
        status: 'completed',
      },
    })
    const { POST } = await import('./route')
    const res = await POST(
      new Request(`http://localhost/api/generations/${gen.id}/cancel`, { method: 'POST' }),
      { params: Promise.resolve({ id: gen.id }) }
    )
    expect(res.status).toBe(200)
    expect((await res.json()).data.status).toBe('completed')
  })

  it('다른 유저 generation → 404', async () => {
    const otherSession = await prisma.learningSession.create({ data: { userId: otherUser.id } })
    const gen = await prisma.generation.create({
      data: {
        sessionId: otherSession.id,
        userId: otherUser.id,
        userMessageId: 'msg-o',
        status: 'streaming',
      },
    })
    const { POST } = await import('./route')
    const res = await POST(
      new Request(`http://localhost/api/generations/${gen.id}/cancel`, { method: 'POST' }),
      { params: Promise.resolve({ id: gen.id }) }
    )
    expect(res.status).toBe(404)
  })

  it('존재하지 않는 generation → 404', async () => {
    const { POST } = await import('./route')
    const res = await POST(
      new Request('http://localhost/api/generations/no-such/cancel', { method: 'POST' }),
      { params: Promise.resolve({ id: 'no-such' }) }
    )
    expect(res.status).toBe(404)
  })

  it('완료와 취소 경합: completed이면 답변 보존', async () => {
    // streaming 상태로 시작
    const gen = await prisma.generation.create({
      data: {
        sessionId: testSession.id,
        userId: testUser.id,
        userMessageId: 'msg-race',
        status: 'streaming',
      },
    })

    // 완료 처리 (streaming → completed)
    await prisma.generation.update({
      where: { id: gen.id },
      data: { status: 'completed', assistantMessageId: 'asst-1' },
    })

    // 그 다음 취소 시도
    const { POST } = await import('./route')
    const res = await POST(
      new Request(`http://localhost/api/generations/${gen.id}/cancel`, { method: 'POST' }),
      { params: Promise.resolve({ id: gen.id }) }
    )
    expect(res.status).toBe(200)
    const j = await res.json()
    // completed 상태 그대로 반환
    expect(j.data.status).toBe('completed')
    expect(j.data.assistantMessageId).toBe('asst-1')
  })
})
