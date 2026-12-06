import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { GET } from './route'
import { prisma } from '@/lib/db'
import type { User, Concept } from '@prisma/client'

vi.mock('@/lib/auth', () => ({ auth: vi.fn() }))
import { auth } from '@/lib/auth'
const mockAuth = auth as ReturnType<typeof vi.fn>

let testUser: User
let testConcept: Concept

beforeEach(async () => {
  testUser = await prisma.user.create({ data: { email: `wiki-list-${Date.now()}@test.com` } })
  testConcept = await prisma.concept.create({
    data: { userId: testUser.id, canonicalName: 'React' },
  })
  mockAuth.mockResolvedValue({ user: { id: testUser.id } })
})

afterEach(async () => {
  await prisma.user.delete({ where: { id: testUser.id } }).catch(() => {})
  vi.clearAllMocks()
})

function makeReq(query = '') {
  return new Request(`http://localhost/api/wiki${query}`)
}

describe('GET /api/wiki', () => {
  it('빈 목록 반환', async () => {
    const res = await GET(makeReq())
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data).toEqual([])
    expect(body.page.nextCursor).toBeNull()
  })

  it('위키 목록 반환', async () => {
    await prisma.wiki.create({ data: { userId: testUser.id, conceptId: testConcept.id } })
    const res = await GET(makeReq())
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data).toHaveLength(1)
    expect(body.data[0].title).toBe('React')
    expect(body.data[0].conceptId).toBe(testConcept.id)
  })

  it('q 검색 — 대소문자 무시', async () => {
    await prisma.wiki.create({ data: { userId: testUser.id, conceptId: testConcept.id } })
    const other = await prisma.concept.create({
      data: { userId: testUser.id, canonicalName: 'Node.js' },
    })
    await prisma.wiki.create({ data: { userId: testUser.id, conceptId: other.id } })

    const res = await GET(makeReq('?q=react'))
    const body = await res.json()
    expect(body.data).toHaveLength(1)
    expect(body.data[0].title).toBe('React')
  })

  it('페이지네이션 cursor', async () => {
    // 위키 3개 생성
    const concepts = await Promise.all(
      ['A', 'B', 'C'].map((name) =>
        prisma.concept.create({ data: { userId: testUser.id, canonicalName: name } })
      )
    )
    for (const c of concepts) {
      await prisma.wiki.create({ data: { userId: testUser.id, conceptId: c.id } })
      await new Promise((r) => setTimeout(r, 5)) // updatedAt 순서 보장
    }

    const page1 = await GET(makeReq('?limit=2'))
    const body1 = await page1.json()
    expect(body1.data).toHaveLength(2)
    expect(body1.page.nextCursor).not.toBeNull()

    const page2 = await GET(makeReq(`?limit=2&cursor=${body1.page.nextCursor}`))
    const body2 = await page2.json()
    expect(body2.data).toHaveLength(1)
    expect(body2.page.nextCursor).toBeNull()
  })

  it('401 미인증', async () => {
    mockAuth.mockResolvedValue(null)
    const res = await GET(makeReq())
    expect(res.status).toBe(401)
  })

  it('사용자 격리 — 타 사용자 위키 반환 안 함', async () => {
    const other = await prisma.user.create({ data: { email: `other-wiki-${Date.now()}@test.com` } })
    const otherConcept = await prisma.concept.create({
      data: { userId: other.id, canonicalName: 'React' },
    })
    await prisma.wiki.create({ data: { userId: other.id, conceptId: otherConcept.id } })

    const res = await GET(makeReq())
    const body = await res.json()
    expect(body.data).toHaveLength(0)

    await prisma.user.delete({ where: { id: other.id } }).catch(() => {})
  })
})
