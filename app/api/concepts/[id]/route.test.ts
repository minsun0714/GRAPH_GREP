import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { GET, PATCH, DELETE } from './route'
import { prisma } from '@/lib/db'
import type { User, LearningSession } from '@prisma/client'

vi.mock('@/lib/auth', () => ({ auth: vi.fn() }))
import { auth } from '@/lib/auth'
const mockAuth = auth as ReturnType<typeof vi.fn>

let testUser: User
let testSession: LearningSession

beforeEach(async () => {
  testUser = await prisma.user.create({
    data: { email: `concept-test-${Date.now()}@test.com` },
  })
  testSession = await prisma.learningSession.create({ data: { userId: testUser.id } })
  mockAuth.mockResolvedValue({ user: { id: testUser.id } })
})

afterEach(async () => {
  await prisma.user.delete({ where: { id: testUser.id } }).catch(() => {})
  vi.clearAllMocks()
})

function makeReq(id: string, method = 'GET', body?: unknown) {
  return new Request(`http://localhost/api/concepts/${id}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
}

describe('GET /api/concepts/:id', () => {
  it('개념 상세 반환', async () => {
    const c = await prisma.concept.create({
      data: { userId: testUser.id, canonicalName: 'React', description: 'UI 라이브러리' },
    })
    await prisma.sessionConcept.create({ data: { sessionId: testSession.id, conceptId: c.id } })

    const res = await GET(makeReq(c.id), { params: Promise.resolve({ id: c.id }) })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.name).toBe('React')
    expect(body.data.sources).toHaveLength(1)
    expect(body.data.wikiTarget).toBeNull()
  })

  it('404 없는 개념', async () => {
    const res = await GET(makeReq('nonexistent'), {
      params: Promise.resolve({ id: 'nonexistent' }),
    })
    expect(res.status).toBe(404)
  })

  it('404 타 사용자 개념', async () => {
    const other = await prisma.user.create({ data: { email: `other2-${Date.now()}@test.com` } })
    const c = await prisma.concept.create({
      data: { userId: other.id, canonicalName: 'OtherConcept', description: '' },
    })
    const res = await GET(makeReq(c.id), { params: Promise.resolve({ id: c.id }) })
    expect(res.status).toBe(404)
    await prisma.user.delete({ where: { id: other.id } }).catch(() => {})
  })
})

describe('PATCH /api/concepts/:id', () => {
  it('이름 변경', async () => {
    const c = await prisma.concept.create({
      data: { userId: testUser.id, canonicalName: 'React', description: '' },
    })
    const res = await PATCH(makeReq(c.id, 'PATCH', { name: 'React.js' }), {
      params: Promise.resolve({ id: c.id }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.name).toBe('React.js')
  })

  it('설명 변경', async () => {
    const c = await prisma.concept.create({
      data: { userId: testUser.id, canonicalName: 'Vue', description: '' },
    })
    const res = await PATCH(makeReq(c.id, 'PATCH', { description: 'UI 프레임워크' }), {
      params: Promise.resolve({ id: c.id }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.description).toBe('UI 프레임워크')
  })

  it('409 중복 이름', async () => {
    await prisma.concept.create({
      data: { userId: testUser.id, canonicalName: 'Existing', description: '' },
    })
    const c = await prisma.concept.create({
      data: { userId: testUser.id, canonicalName: 'Other', description: '' },
    })
    const res = await PATCH(makeReq(c.id, 'PATCH', { name: 'Existing' }), {
      params: Promise.resolve({ id: c.id }),
    })
    expect(res.status).toBe(409)
    const body = await res.json()
    expect(body.code).toBe('CONCEPT_NAME_CONFLICT')
  })

  it('400 필드 없음', async () => {
    const c = await prisma.concept.create({
      data: { userId: testUser.id, canonicalName: 'X', description: '' },
    })
    const res = await PATCH(makeReq(c.id, 'PATCH', {}), {
      params: Promise.resolve({ id: c.id }),
    })
    expect(res.status).toBe(400)
  })
})

describe('DELETE /api/concepts/:id', () => {
  it('개념 삭제 및 관련 데이터 cascade', async () => {
    const c1 = await prisma.concept.create({
      data: { userId: testUser.id, canonicalName: 'DeleteMe', description: '' },
    })
    const c2 = await prisma.concept.create({
      data: { userId: testUser.id, canonicalName: 'Related', description: '' },
    })
    await prisma.sessionConcept.create({ data: { sessionId: testSession.id, conceptId: c1.id } })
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

    const res = await DELETE(
      new Request(`http://localhost/api/concepts/${c1.id}`, { method: 'DELETE' }),
      {
        params: Promise.resolve({ id: c1.id }),
      }
    )
    expect(res.status).toBe(204)

    // cascade: SessionConcept, ConceptRelation 삭제 확인
    const sc = await prisma.sessionConcept.findFirst({ where: { conceptId: c1.id } })
    expect(sc).toBeNull()
    const rel = await prisma.conceptRelation.findFirst({ where: { sourceConceptId: c1.id } })
    expect(rel).toBeNull()
  })

  it('404 없는 개념', async () => {
    const res = await DELETE(
      new Request('http://localhost/api/concepts/nonexistent', { method: 'DELETE' }),
      { params: Promise.resolve({ id: 'nonexistent' }) }
    )
    expect(res.status).toBe(404)
  })

  it('세션 삭제 후 개념 보존', async () => {
    const c = await prisma.concept.create({
      data: { userId: testUser.id, canonicalName: 'Preserved', description: '' },
    })
    await prisma.sessionConcept.create({ data: { sessionId: testSession.id, conceptId: c.id } })

    // 세션 삭제
    await prisma.learningSession.delete({ where: { id: testSession.id } })

    // 개념 보존 확인
    const still = await prisma.concept.findUnique({ where: { id: c.id } })
    expect(still).not.toBeNull()
  })
})
