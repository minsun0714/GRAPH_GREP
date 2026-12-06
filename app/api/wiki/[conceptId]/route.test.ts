import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { GET, DELETE } from './route'
import { prisma } from '@/lib/db'
import type { User, LearningSession, Concept, Wiki } from '@prisma/client'

vi.mock('@/lib/auth', () => ({ auth: vi.fn() }))
import { auth } from '@/lib/auth'
const mockAuth = auth as ReturnType<typeof vi.fn>

let testUser: User
let testSession: LearningSession
let testConcept: Concept
let testWiki: Wiki

beforeEach(async () => {
  testUser = await prisma.user.create({ data: { email: `wiki-get-${Date.now()}@test.com` } })
  testSession = await prisma.learningSession.create({ data: { userId: testUser.id } })
  testConcept = await prisma.concept.create({
    data: { userId: testUser.id, canonicalName: 'Docker' },
  })
  testWiki = await prisma.wiki.create({ data: { userId: testUser.id, conceptId: testConcept.id } })
  mockAuth.mockResolvedValue({ user: { id: testUser.id } })
})

afterEach(async () => {
  await prisma.user.delete({ where: { id: testUser.id } }).catch(() => {})
  vi.clearAllMocks()
})

function makeGetReq(conceptId: string, query = '') {
  return new Request(`http://localhost/api/wiki/${conceptId}${query}`)
}
function makeDeleteReq(conceptId: string) {
  return new Request(`http://localhost/api/wiki/${conceptId}`, { method: 'DELETE' })
}

describe('GET /api/wiki/:conceptId', () => {
  it('섹션 없는 위키 — empty-document target 반환', async () => {
    const res = await GET(makeGetReq(testConcept.id), {
      params: Promise.resolve({ conceptId: testConcept.id }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.sections).toEqual([])
    expect(body.data.target.reason).toBe('empty-document')
    expect(body.data.target.sectionKey).toBeNull()
    expect(body.data.sourceState).toBe('none')
  })

  it('섹션 있는 위키 — first-section fallback', async () => {
    const section = await prisma.wikiSection.create({
      data: { wikiId: testWiki.id, heading: '개요', content: '도커 설명', order: 0 },
    })

    const res = await GET(makeGetReq(testConcept.id), {
      params: Promise.resolve({ conceptId: testConcept.id }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.sections).toHaveLength(1)
    expect(body.data.target.reason).toBe('first-section')
    expect(body.data.target.sectionKey).toBe(section.stableKey)
  })

  it('sectionKey 명시 — explicit-section', async () => {
    const section = await prisma.wikiSection.create({
      data: { wikiId: testWiki.id, heading: '개요', content: '도커', order: 0 },
    })

    const res = await GET(makeGetReq(testConcept.id, `?sectionKey=${section.stableKey}`), {
      params: Promise.resolve({ conceptId: testConcept.id }),
    })
    const body = await res.json()
    expect(body.data.target.reason).toBe('explicit-section')
    expect(body.data.target.sectionKey).toBe(section.stableKey)
  })

  it('존재하지 않는 sectionKey — first-section fallback (404 아님)', async () => {
    const section = await prisma.wikiSection.create({
      data: { wikiId: testWiki.id, heading: '개요', content: '도커', order: 0 },
    })

    const res = await GET(makeGetReq(testConcept.id, '?sectionKey=nonexistent-key'), {
      params: Promise.resolve({ conceptId: testConcept.id }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.target.reason).toBe('first-section')
    expect(body.data.target.sectionKey).toBe(section.stableKey)
  })

  it('sessionId 기준 session-source target 선택', async () => {
    await prisma.message.create({
      data: { sessionId: testSession.id, role: 'user', content: 'q' },
    })
    const msg2 = await prisma.message.create({
      data: { sessionId: testSession.id, role: 'assistant', content: 'a' },
    })

    await prisma.wikiSection.create({
      data: { wikiId: testWiki.id, heading: '개요', content: '...', order: 0 },
    })
    const section2 = await prisma.wikiSection.create({
      data: { wikiId: testWiki.id, heading: '상세', content: '...', order: 1 },
    })

    // section2가 현재 세션의 출처
    await prisma.wikiSectionSource.create({
      data: { wikiSectionId: section2.id, sessionId: testSession.id, messageId: msg2.id },
    })

    const res = await GET(makeGetReq(testConcept.id, `?sessionId=${testSession.id}`), {
      params: Promise.resolve({ conceptId: testConcept.id }),
    })
    const body = await res.json()
    expect(body.data.target.reason).toBe('session-source')
    expect(body.data.target.sectionKey).toBe(section2.stableKey)
  })

  it('sessionId 소유권 검증 — 타 사용자 세션 404', async () => {
    const other = await prisma.user.create({ data: { email: `other2-${Date.now()}@test.com` } })
    const otherSession = await prisma.learningSession.create({ data: { userId: other.id } })

    const res = await GET(makeGetReq(testConcept.id, `?sessionId=${otherSession.id}`), {
      params: Promise.resolve({ conceptId: testConcept.id }),
    })
    expect(res.status).toBe(404)

    await prisma.user.delete({ where: { id: other.id } }).catch(() => {})
  })

  it('위키 없으면 WIKI_NOT_FOUND', async () => {
    const noWikiConcept = await prisma.concept.create({
      data: { userId: testUser.id, canonicalName: 'Kubernetes' },
    })
    const res = await GET(makeGetReq(noWikiConcept.id), {
      params: Promise.resolve({ conceptId: noWikiConcept.id }),
    })
    expect(res.status).toBe(404)
    const body = await res.json()
    expect(body.code).toBe('WIKI_NOT_FOUND')
  })

  it('세션 삭제 후 출처 없어도 위키 조회 가능', async () => {
    // WikiSource 추가 후 세션 삭제
    await prisma.wikiSource.create({ data: { wikiId: testWiki.id, sessionId: testSession.id } })
    await prisma.learningSession.delete({ where: { id: testSession.id } })
    testSession = null as unknown as LearningSession // suppress afterEach delete attempt

    const res = await GET(makeGetReq(testConcept.id), {
      params: Promise.resolve({ conceptId: testConcept.id }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.sources).toHaveLength(0)
    expect(body.data.sourceState).toBe('none')
  })

  it('401 미인증', async () => {
    mockAuth.mockResolvedValue(null)
    const res = await GET(makeGetReq(testConcept.id), {
      params: Promise.resolve({ conceptId: testConcept.id }),
    })
    expect(res.status).toBe(401)
  })
})

describe('DELETE /api/wiki/:conceptId', () => {
  it('위키 삭제 — 개념 보존', async () => {
    const res = await DELETE(makeDeleteReq(testConcept.id), {
      params: Promise.resolve({ conceptId: testConcept.id }),
    })
    expect(res.status).toBe(204)

    const wiki = await prisma.wiki.findFirst({ where: { id: testWiki.id } })
    expect(wiki).toBeNull()

    const concept = await prisma.concept.findFirst({ where: { id: testConcept.id } })
    expect(concept).not.toBeNull()
  })

  it('활성 작업 중 삭제 시도 — 409 RESOURCE_BUSY', async () => {
    await prisma.wikiJob.create({
      data: {
        userId: testUser.id,
        conceptId: testConcept.id,
        sessionId: testSession.id,
        status: 'running',
        idempotencyKey: 'key-1',
      },
    })

    const res = await DELETE(makeDeleteReq(testConcept.id), {
      params: Promise.resolve({ conceptId: testConcept.id }),
    })
    expect(res.status).toBe(409)
    const body = await res.json()
    expect(body.code).toBe('RESOURCE_BUSY')
  })

  it('없는 위키 삭제 — 404', async () => {
    const noWikiConcept = await prisma.concept.create({
      data: { userId: testUser.id, canonicalName: 'Unknown' },
    })
    const res = await DELETE(makeDeleteReq(noWikiConcept.id), {
      params: Promise.resolve({ conceptId: noWikiConcept.id }),
    })
    expect(res.status).toBe(404)
  })

  it('401 미인증', async () => {
    mockAuth.mockResolvedValue(null)
    const res = await DELETE(makeDeleteReq(testConcept.id), {
      params: Promise.resolve({ conceptId: testConcept.id }),
    })
    expect(res.status).toBe(401)
  })

  it('타 사용자 위키 삭제 불가 — 404', async () => {
    const other = await prisma.user.create({ data: { email: `other3-${Date.now()}@test.com` } })
    const otherConcept = await prisma.concept.create({
      data: { userId: other.id, canonicalName: 'React' },
    })
    await prisma.wiki.create({ data: { userId: other.id, conceptId: otherConcept.id } })

    const res = await DELETE(makeDeleteReq(otherConcept.id), {
      params: Promise.resolve({ conceptId: otherConcept.id }),
    })
    expect(res.status).toBe(404)

    await prisma.user.delete({ where: { id: other.id } }).catch(() => {})
  })
})
