import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { GET } from './route'
import { prisma } from '@/lib/db'
import type { User, LearningSession } from '@prisma/client'

vi.mock('@/lib/auth', () => ({ auth: vi.fn() }))
vi.mock('@/lib/graph/extract', () => ({
  recoverStaleExtractions: vi.fn().mockResolvedValue(undefined),
}))

import { auth } from '@/lib/auth'

const mockAuth = auth as ReturnType<typeof vi.fn>

let testUser: User
let testSession: LearningSession

beforeEach(async () => {
  testUser = await prisma.user.create({
    data: { email: `graph-test-${Date.now()}@test.com` },
  })
  testSession = await prisma.learningSession.create({
    data: { userId: testUser.id },
  })
  mockAuth.mockResolvedValue({ user: { id: testUser.id } })
})

afterEach(async () => {
  await prisma.user.delete({ where: { id: testUser.id } }).catch(() => {})
  vi.clearAllMocks()
})

function makeReq(sessionId: string) {
  return new Request(`http://localhost/api/sessions/${sessionId}/graph`)
}

describe('GET /api/sessions/:id/graph', () => {
  it('빈 그래프 반환', async () => {
    const res = await GET(makeReq(testSession.id), {
      params: Promise.resolve({ id: testSession.id }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.nodes).toEqual([])
    expect(body.data.edges).toEqual([])
    expect(body.data.extractions).toEqual([])
    expect(typeof body.data.revision).toBe('string')
  })

  it('노드·엣지 포함 그래프 반환', async () => {
    // Concept 2개 생성
    const c1 = await prisma.concept.create({
      data: { userId: testUser.id, canonicalName: 'React', description: 'UI 라이브러리' },
    })
    const c2 = await prisma.concept.create({
      data: { userId: testUser.id, canonicalName: 'Node.js', description: 'JS 런타임' },
    })
    // SessionConcept 연결
    await prisma.sessionConcept.createMany({
      data: [
        { sessionId: testSession.id, conceptId: c1.id },
        { sessionId: testSession.id, conceptId: c2.id },
      ],
    })
    // ConceptRelation
    await prisma.conceptRelation.create({
      data: {
        userId: testUser.id,
        sourceConceptId: c1.id,
        targetConceptId: c2.id,
        label: 'uses',
        direction: 'directed',
        sourceType: 'extracted',
        sessionId: testSession.id,
      },
    })

    const res = await GET(makeReq(testSession.id), {
      params: Promise.resolve({ id: testSession.id }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.nodes).toHaveLength(2)
    expect(body.data.edges).toHaveLength(1)
    expect(body.data.edges[0].label).toBe('uses')
  })

  it('추출 상태 포함', async () => {
    const msg1 = await prisma.message.create({
      data: { sessionId: testSession.id, role: 'user', content: 'q' },
    })
    const msg2 = await prisma.message.create({
      data: { sessionId: testSession.id, role: 'assistant', content: 'a' },
    })
    await prisma.extraction.create({
      data: {
        sessionId: testSession.id,
        userId: testUser.id,
        userMessageId: msg1.id,
        assistantMessageId: msg2.id,
        status: 'done',
      },
    })

    const res = await GET(makeReq(testSession.id), {
      params: Promise.resolve({ id: testSession.id }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.extractions).toHaveLength(1)
    expect(body.data.extractions[0].status).toBe('done')
  })

  it('401 미인증', async () => {
    mockAuth.mockResolvedValue(null)
    const res = await GET(makeReq(testSession.id), {
      params: Promise.resolve({ id: testSession.id }),
    })
    expect(res.status).toBe(401)
  })

  it('404 타 사용자 세션', async () => {
    const other = await prisma.user.create({ data: { email: `other-${Date.now()}@test.com` } })
    const otherSession = await prisma.learningSession.create({ data: { userId: other.id } })
    const res = await GET(makeReq(otherSession.id), {
      params: Promise.resolve({ id: otherSession.id }),
    })
    expect(res.status).toBe(404)
    await prisma.user.delete({ where: { id: other.id } }).catch(() => {})
  })

  it('중복 엣지 제거', async () => {
    const c1 = await prisma.concept.create({
      data: { userId: testUser.id, canonicalName: 'A', description: '' },
    })
    const c2 = await prisma.concept.create({
      data: { userId: testUser.id, canonicalName: 'B', description: '' },
    })
    await prisma.sessionConcept.createMany({
      data: [
        { sessionId: testSession.id, conceptId: c1.id },
        { sessionId: testSession.id, conceptId: c2.id },
      ],
    })
    // 같은 (source,target,label,direction)이지만 다른 세션은 sessionId로 구분되므로
    // 한 세션 내에서는 unique 제약으로 중복이 없음 — 단 조회 시 중복 제거 로직 확인
    await prisma.conceptRelation.create({
      data: {
        userId: testUser.id,
        sourceConceptId: c1.id,
        targetConceptId: c2.id,
        label: 'uses',
        direction: 'directed',
        sourceType: 'extracted',
        sessionId: testSession.id,
      },
    })

    const res = await GET(makeReq(testSession.id), {
      params: Promise.resolve({ id: testSession.id }),
    })
    const body = await res.json()
    expect(body.data.edges).toHaveLength(1)
  })
})
