vi.mock('@/lib/tags/classify', () => ({ scheduleTags: vi.fn(async () => 0) }))
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { POST } from './route'
import { prisma } from '@/lib/db'
import type { User, LearningSession, Concept } from '@prisma/client'

vi.mock('@/lib/auth', () => ({ auth: vi.fn() }))
vi.mock('@vercel/functions', () => ({ waitUntil: vi.fn() }))
vi.mock('@/lib/wiki/generate', () => ({
  runWikiJob: vi.fn().mockResolvedValue(undefined),
  recoverStaleWikiJobs: vi.fn().mockResolvedValue(undefined),
}))

import { auth } from '@/lib/auth'
const mockAuth = auth as ReturnType<typeof vi.fn>

let testUser: User
let testSession: LearningSession
let testConcept: Concept

beforeEach(async () => {
  testUser = await prisma.user.create({ data: { email: `wiki-gen-${Date.now()}@test.com` } })
  testSession = await prisma.learningSession.create({ data: { userId: testUser.id } })
  testConcept = await prisma.concept.create({
    data: { userId: testUser.id, canonicalName: 'Kubernetes' },
  })

  // 완료된 메시지 생성 (NO_SOURCE_MESSAGES 방지)
  await prisma.message.create({
    data: {
      sessionId: testSession.id,
      role: 'assistant',
      content: '...',
      extractionStatus: 'done',
    },
  })

  mockAuth.mockResolvedValue({ user: { id: testUser.id } })
})

afterEach(async () => {
  await prisma.user.delete({ where: { id: testUser.id } }).catch(() => {})
  vi.clearAllMocks()
})

function makeReq(conceptId: string, sessionId: string, idemKey: string) {
  return new Request(`http://localhost/api/wiki/${conceptId}/generations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'idempotency-key': idemKey },
    body: JSON.stringify({ sessionId }),
  })
}

describe('POST /api/wiki/:conceptId/generations', () => {
  it('작업 생성 — 202 반환', async () => {
    const res = await POST(makeReq(testConcept.id, testSession.id, 'key-new-1'), {
      params: Promise.resolve({ conceptId: testConcept.id }),
    })
    expect(res.status).toBe(202)
    const body = await res.json()
    expect(body.data.status).toBe('pending')
    expect(body.data.conceptId).toBe(testConcept.id)
    expect(body.data.sessionId).toBe(testSession.id)
  })

  it('멱등성 — 같은 키 재요청 시 같은 작업 반환', async () => {
    const r1 = await POST(makeReq(testConcept.id, testSession.id, 'key-idem'), {
      params: Promise.resolve({ conceptId: testConcept.id }),
    })
    const b1 = await r1.json()

    const r2 = await POST(makeReq(testConcept.id, testSession.id, 'key-idem'), {
      params: Promise.resolve({ conceptId: testConcept.id }),
    })
    expect(r2.status).toBe(202)
    const b2 = await r2.json()
    expect(b2.data.id).toBe(b1.data.id)
  })

  it('멱등성 충돌 — 같은 키·다른 body', async () => {
    const other = await prisma.learningSession.create({ data: { userId: testUser.id } })
    await prisma.message.create({
      data: { sessionId: other.id, role: 'assistant', content: '...', extractionStatus: 'done' },
    })

    await POST(makeReq(testConcept.id, testSession.id, 'key-conflict'), {
      params: Promise.resolve({ conceptId: testConcept.id }),
    })

    const res = await POST(makeReq(testConcept.id, other.id, 'key-conflict'), {
      params: Promise.resolve({ conceptId: testConcept.id }),
    })
    expect(res.status).toBe(409)
    const body = await res.json()
    expect(body.code).toBe('IDEMPOTENCY_CONFLICT')
  })

  it('활성 작업 존재 — 409 GENERATION_IN_PROGRESS + jobId', async () => {
    // 첫 번째 작업 생성
    await POST(makeReq(testConcept.id, testSession.id, 'key-active-1'), {
      params: Promise.resolve({ conceptId: testConcept.id }),
    })

    // 두 번째 요청 (다른 키)
    const res = await POST(makeReq(testConcept.id, testSession.id, 'key-active-2'), {
      params: Promise.resolve({ conceptId: testConcept.id }),
    })
    expect(res.status).toBe(409)
    const body = await res.json()
    expect(body.code).toBe('GENERATION_IN_PROGRESS')
    expect(typeof body.details.jobId).toBe('string')
  })

  it('완료된 메시지 없음 — 422 NO_SOURCE_MESSAGES', async () => {
    const emptyConcept = await prisma.concept.create({
      data: { userId: testUser.id, canonicalName: 'Empty' },
    })
    const emptySession = await prisma.learningSession.create({ data: { userId: testUser.id } })

    const res = await POST(makeReq(emptyConcept.id, emptySession.id, 'key-no-msg'), {
      params: Promise.resolve({ conceptId: emptyConcept.id }),
    })
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.code).toBe('NO_SOURCE_MESSAGES')
  })

  it('Idempotency-Key 헤더 없으면 400', async () => {
    const req = new Request(`http://localhost/api/wiki/${testConcept.id}/generations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: testSession.id }),
    })
    const res = await POST(req, { params: Promise.resolve({ conceptId: testConcept.id }) })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.code).toBe('MISSING_IDEMPOTENCY_KEY')
  })

  it('401 미인증', async () => {
    mockAuth.mockResolvedValue(null)
    const res = await POST(makeReq(testConcept.id, testSession.id, 'key-unauth'), {
      params: Promise.resolve({ conceptId: testConcept.id }),
    })
    expect(res.status).toBe(401)
  })

  it('타 사용자 개념 — 404', async () => {
    const other = await prisma.user.create({ data: { email: `other4-${Date.now()}@test.com` } })
    const otherConcept = await prisma.concept.create({
      data: { userId: other.id, canonicalName: 'React' },
    })

    const res = await POST(makeReq(otherConcept.id, testSession.id, 'key-other-concept'), {
      params: Promise.resolve({ conceptId: otherConcept.id }),
    })
    expect(res.status).toBe(404)

    await prisma.user.delete({ where: { id: other.id } }).catch(() => {})
  })

  it('동시 생성 요청 — 하나만 성공', async () => {
    // 같은 개념에 다른 키로 동시 요청
    const [r1, r2] = await Promise.all([
      POST(makeReq(testConcept.id, testSession.id, 'key-concurrent-1'), {
        params: Promise.resolve({ conceptId: testConcept.id }),
      }),
      POST(makeReq(testConcept.id, testSession.id, 'key-concurrent-2'), {
        params: Promise.resolve({ conceptId: testConcept.id }),
      }),
    ])
    const statuses = [r1.status, r2.status]
    expect(statuses).toContain(202)
    expect(statuses).toContain(409)
  })
})
