import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { POST } from './route'
import { prisma } from '@/lib/db'
import type { User, LearningSession } from '@prisma/client'

vi.mock('@/lib/auth', () => ({ auth: vi.fn() }))
vi.mock('@/lib/graph/extract', () => ({ runExtraction: vi.fn().mockResolvedValue(undefined) }))

import { auth } from '@/lib/auth'
const mockAuth = auth as ReturnType<typeof vi.fn>

let testUser: User
let testSession: LearningSession

beforeEach(async () => {
  testUser = await prisma.user.create({
    data: { email: `retry-test-${Date.now()}@test.com` },
  })
  testSession = await prisma.learningSession.create({ data: { userId: testUser.id } })
  mockAuth.mockResolvedValue({ user: { id: testUser.id } })
})

afterEach(async () => {
  await prisma.user.delete({ where: { id: testUser.id } }).catch(() => {})
  vi.clearAllMocks()
})

async function makeExtraction(status: string) {
  const msg1 = await prisma.message.create({
    data: { sessionId: testSession.id, role: 'user', content: 'q' },
  })
  const msg2 = await prisma.message.create({
    data: { sessionId: testSession.id, role: 'assistant', content: 'a', extractionStatus: status },
  })
  return prisma.extraction.create({
    data: {
      sessionId: testSession.id,
      userId: testUser.id,
      userMessageId: msg1.id,
      assistantMessageId: msg2.id,
      status,
      errorCode: status === 'failed' ? 'AI_EXTRACTION_FAILED' : null,
    },
  })
}

function makeReq(id: string) {
  return new Request(`http://localhost/api/extractions/${id}/retry`, {
    method: 'POST',
    headers: { 'Idempotency-Key': `retry-key-${Date.now()}` },
    body: '{}',
  })
}

describe('POST /api/extractions/:id/retry', () => {
  it('failed → pending으로 전환하고 202 반환', async () => {
    const extraction = await makeExtraction('failed')
    const res = await POST(makeReq(extraction.id), {
      params: Promise.resolve({ id: extraction.id }),
    })
    expect(res.status).toBe(202)
    const body = await res.json()
    expect(body.data.status).toBe('pending')
    expect(body.data.errorCode).toBeNull()

    // DB 확인
    const updated = await prisma.extraction.findUnique({ where: { id: extraction.id } })
    expect(updated?.status).toBe('pending')
    expect(updated?.errorCode).toBeNull()
  })

  it('409 done 상태 재시도 불가', async () => {
    const extraction = await makeExtraction('done')
    const res = await POST(makeReq(extraction.id), {
      params: Promise.resolve({ id: extraction.id }),
    })
    expect(res.status).toBe(409)
    const body = await res.json()
    expect(body.code).toBe('INVALID_EXTRACTION_STATE')
  })

  it('409 pending 상태 재시도 불가', async () => {
    const extraction = await makeExtraction('pending')
    const res = await POST(makeReq(extraction.id), {
      params: Promise.resolve({ id: extraction.id }),
    })
    expect(res.status).toBe(409)
  })

  it('400 Idempotency-Key 누락', async () => {
    const extraction = await makeExtraction('failed')
    const res = await POST(
      new Request(`http://localhost/api/extractions/${extraction.id}/retry`, {
        method: 'POST',
        body: '{}',
      }),
      { params: Promise.resolve({ id: extraction.id }) }
    )
    expect(res.status).toBe(400)
  })

  it('404 타 사용자 추출', async () => {
    const other = await prisma.user.create({ data: { email: `other3-${Date.now()}@test.com` } })
    const otherSession = await prisma.learningSession.create({ data: { userId: other.id } })
    const msg1 = await prisma.message.create({
      data: { sessionId: otherSession.id, role: 'user', content: 'q' },
    })
    const msg2 = await prisma.message.create({
      data: { sessionId: otherSession.id, role: 'assistant', content: 'a' },
    })
    const extraction = await prisma.extraction.create({
      data: {
        sessionId: otherSession.id,
        userId: other.id,
        userMessageId: msg1.id,
        assistantMessageId: msg2.id,
        status: 'failed',
      },
    })
    const res = await POST(makeReq(extraction.id), {
      params: Promise.resolve({ id: extraction.id }),
    })
    expect(res.status).toBe(404)
    await prisma.user.delete({ where: { id: other.id } }).catch(() => {})
  })
})
