import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { prisma } from '@/lib/db'
import { hashDraftToken } from '@/lib/draft-token'

const limitMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/rate-limit', () => ({
  draftRateLimitKey: () => 'route-test',
  consumeDraftLimit: limitMock,
}))

// --- next/headers mock ---
// 쿠키 상태를 테스트마다 초기화하는 인메모리 jar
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

// --- route handlers (mock 선언 후 import) ---
const { POST, GET, DELETE } = await import('./route')

// 테스트용 고유 접두사로 cleanup을 안전하게
const Q = '__test__draft__'

function postReq(body: unknown, originOverride?: string) {
  return new Request('http://localhost:3000/api/draft', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: originOverride ?? 'http://localhost:3000',
    },
    body: JSON.stringify(body),
  })
}

function deleteReq(originOverride?: string) {
  return new Request('http://localhost:3000/api/draft', {
    method: 'DELETE',
    headers: { Origin: originOverride ?? 'http://localhost:3000' },
  })
}

beforeEach(() => {
  mockJar.clear()
  limitMock.mockReset().mockResolvedValue({ allowed: true, retryAfter: 0 })
})

afterEach(async () => {
  await prisma.draft.deleteMany({ where: { question: { startsWith: Q } } })
})

describe('POST /api/draft', () => {
  it('정상 저장 — 201과 Draft 반환, 쿠키 설정', async () => {
    const res = await POST(postReq({ question: `${Q}질문`, intent: 'send' }))
    expect(res.status).toBe(201)

    const body = (await res.json()) as {
      data: { question: string; intent: string; status: string }
    }
    expect(body.data.question).toBe(`${Q}질문`)
    expect(body.data.intent).toBe('send')
    expect(body.data.status).toBe('pending')

    // 쿠키가 jar에 설정됐는지 확인
    expect(mockJar.has('draft-token')).toBe(true)
  })

  it('잘못된 입력 — 빈 question → 400', async () => {
    const res = await POST(postReq({ question: '   ', intent: 'send' }))
    expect(res.status).toBe(400)
  })

  it('잘못된 입력 — 잘못된 intent → 400', async () => {
    const res = await POST(postReq({ question: `${Q}질문`, intent: 'invalid' }))
    expect(res.status).toBe(400)
  })

  it('Origin 불일치 → 400', async () => {
    const res = await POST(postReq({ question: `${Q}질문`, intent: 'send' }, 'http://evil.com'))
    expect(res.status).toBe(400)
  })

  it('Origin 없음 → 400', async () => {
    const req = new Request('http://localhost:3000/api/draft', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: `${Q}질문`, intent: 'send' }),
    })
    const res = await POST(req)
    expect(res.status).toBe(400)
  })

  it('pending 초안 교체 — 기존 삭제, 새 초안 생성 (원자성)', async () => {
    // 첫 번째 초안 생성
    await POST(postReq({ question: `${Q}첫번째`, intent: 'send' }))
    const oldToken = mockJar.get('draft-token')!
    const oldHash = hashDraftToken(oldToken)

    // 두 번째 초안으로 교체
    const res2 = await POST(postReq({ question: `${Q}두번째`, intent: 'restore' }))
    expect(res2.status).toBe(201)

    // 첫 번째 초안은 DB에서 삭제됨
    const oldDraft = await prisma.draft.findUnique({ where: { tokenHash: oldHash } })
    expect(oldDraft).toBeNull()

    // 새 초안은 DB에 존재
    const newToken = mockJar.get('draft-token')!
    const newHash = hashDraftToken(newToken)
    const newDraft = await prisma.draft.findUnique({ where: { tokenHash: newHash } })
    expect(newDraft?.question).toBe(`${Q}두번째`)
  })

  it('sent 초안은 교체하지 않고 새 초안 생성', async () => {
    // sent 상태 초안을 직접 DB에 삽입
    const sentToken = 'a'.repeat(64)
    const sentHash = hashDraftToken(sentToken)
    await prisma.draft.create({
      data: {
        question: `${Q}sent`,
        intent: 'send',
        status: 'sent',
        tokenHash: sentHash,
        expiresAt: new Date(Date.now() + 60_000),
      },
    })
    mockJar.set('draft-token', sentToken)

    const res = await POST(postReq({ question: `${Q}new`, intent: 'restore' }))
    expect(res.status).toBe(201)

    // sent 초안은 그대로 남아있어야 함
    const sentDraft = await prisma.draft.findUnique({ where: { tokenHash: sentHash } })
    expect(sentDraft).not.toBeNull()
  })
})

describe('GET /api/draft', () => {
  it('정상 조회 — 200과 Draft 반환', async () => {
    await POST(postReq({ question: `${Q}조회테스트`, intent: 'send' }))

    const res = await GET()
    expect(res.status).toBe(200)
    const body = (await res.json()) as { data: { question: string } }
    expect(body.data.question).toBe(`${Q}조회테스트`)
  })

  it('쿠키 없음 → 404', async () => {
    const res = await GET()
    expect(res.status).toBe(404)
    const body = (await res.json()) as { code: string }
    expect(body.code).toBe('DRAFT_NOT_FOUND')
  })

  it('토큰 불일치 (DB에 없는 해시) → 404', async () => {
    mockJar.set('draft-token', 'b'.repeat(64))
    const res = await GET()
    expect(res.status).toBe(404)
  })

  it('만료된 초안 → 404 + DB 정리', async () => {
    const expiredToken = 'c'.repeat(64)
    const expiredHash = hashDraftToken(expiredToken)
    await prisma.draft.create({
      data: {
        question: `${Q}만료`,
        intent: 'send',
        tokenHash: expiredHash,
        expiresAt: new Date(Date.now() - 1000), // 이미 만료
      },
    })
    mockJar.set('draft-token', expiredToken)

    const res = await GET()
    expect(res.status).toBe(404)

    // DB에서 정리됐는지 확인
    const draft = await prisma.draft.findUnique({ where: { tokenHash: expiredHash } })
    expect(draft).toBeNull()
  })
})

describe('DELETE /api/draft', () => {
  it('정상 삭제 — 204, 쿠키 제거, DB 삭제', async () => {
    await POST(postReq({ question: `${Q}삭제테스트`, intent: 'send' }))
    const token = mockJar.get('draft-token')!
    const hash = hashDraftToken(token)

    const res = await DELETE(deleteReq())
    expect(res.status).toBe(204)
    expect(mockJar.has('draft-token')).toBe(false)

    const draft = await prisma.draft.findUnique({ where: { tokenHash: hash } })
    expect(draft).toBeNull()
  })

  it('쿠키 없어도 204 반환', async () => {
    const res = await DELETE(deleteReq())
    expect(res.status).toBe(204)
  })

  it('Origin 불일치 → 400', async () => {
    const res = await DELETE(deleteReq('http://evil.com'))
    expect(res.status).toBe(400)
  })
})

describe('request limits', () => {
  it('429 preserves existing draft/cookie and does not create a new row', async () => {
    await POST(postReq({ question: `${Q}keep`, intent: 'send' }))
    const token = mockJar.get('draft-token')
    limitMock.mockResolvedValue({ allowed: false, retryAfter: 42 })
    const response = await POST(postReq({ question: `${Q}blocked`, intent: 'send' }))
    expect(response.status).toBe(429)
    expect(response.headers.get('Retry-After')).toBe('42')
    expect(mockJar.get('draft-token')).toBe(token)
    expect(await prisma.draft.count({ where: { question: `${Q}keep` } })).toBe(1)
    expect(await prisma.draft.count({ where: { question: `${Q}blocked` } })).toBe(0)
  })
  it('limiter failure returns 503 before parsing or storage', async () => {
    limitMock.mockRejectedValue(new Error('DB unavailable'))
    const response = await POST(postReq({ question: `${Q}blocked`, intent: 'send' }))
    expect(response.status).toBe(503)
    expect(mockJar.size).toBe(0)
    expect(await prisma.draft.count({ where: { question: `${Q}blocked` } })).toBe(0)
  })
  it('rejects a foreign origin before consuming a budget', async () => {
    await POST(postReq({}, 'https://foreign.example'))
    expect(limitMock).not.toHaveBeenCalled()
  })
})
