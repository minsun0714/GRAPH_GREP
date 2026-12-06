import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { prisma } from '@/lib/db'
import type { User, LearningSession } from '@prisma/client'

vi.mock('@/lib/auth', () => ({ auth: vi.fn() }))
vi.mock('@/lib/ai/provider', () => ({
  getModel: vi.fn(() => ({ provider: 'mock', modelId: 'mock' })),
}))
vi.mock('ai', () => ({
  streamText: vi.fn(),
  generateText: vi.fn(),
}))

import { auth } from '@/lib/auth'
import { streamText, generateText } from 'ai'

const mockAuth = vi.mocked(auth)
const mockStreamText = vi.mocked(streamText)
const mockGenerateText = vi.mocked(generateText)

function makeRequest(body: unknown, extraHeaders: Record<string, string> = {}) {
  return new Request('http://localhost/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
    body: JSON.stringify(body),
  })
}

async function readSseEvents(res: Response): Promise<{ event: string; data: unknown }[]> {
  const text = await res.text()
  const events: { event: string; data: unknown }[] = []
  const blocks = text.split('\n\n').filter(Boolean)
  for (const block of blocks) {
    if (block.startsWith(':')) continue // ping
    const eventMatch = block.match(/^event: (.+)/)
    const dataMatch = block.match(/^data: (.+)/m)
    if (eventMatch && dataMatch) {
      events.push({ event: eventMatch[1].trim(), data: JSON.parse(dataMatch[1].trim()) })
    }
  }
  return events
}

function mockStream(chunks: string[]) {
  async function* textStream() {
    for (const c of chunks) yield c
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  mockStreamText.mockReturnValue({ textStream: textStream() } as any)
}

let testUser: User
let testSession: LearningSession

beforeEach(async () => {
  testUser = await prisma.user.create({ data: { email: `chat-${Date.now()}@example.com` } })
  testSession = await prisma.learningSession.create({ data: { userId: testUser.id } })
  mockAuth.mockResolvedValue({ user: { id: testUser.id } } as ReturnType<
    typeof auth
  > extends Promise<infer T>
    ? T
    : never)
  mockGenerateText.mockResolvedValue({ text: '테스트 제목' } as ReturnType<
    typeof generateText
  > extends Promise<infer T>
    ? T
    : never)
})

afterEach(async () => {
  await prisma.user.delete({ where: { id: testUser.id } }).catch(() => {})
  vi.clearAllMocks()
})

describe('POST /api/chat — 인증·검증', () => {
  it('인증 없으면 401', async () => {
    mockAuth.mockResolvedValue(null as never)
    const { POST } = await import('./route')
    const res = await POST(makeRequest({ userMessage: 'hello' }))
    expect(res.status).toBe(401)
  })

  it('Idempotency-Key 없으면 400', async () => {
    const { POST } = await import('./route')
    const res = await POST(makeRequest({ userMessage: 'hello' }))
    expect(res.status).toBe(400)
  })

  it('빈 userMessage → 400', async () => {
    const { POST } = await import('./route')
    const res = await POST(makeRequest({ userMessage: '' }, { 'Idempotency-Key': 'k' }))
    expect(res.status).toBe(400)
  })

  it('존재하지 않는 sessionId → 404', async () => {
    const { POST } = await import('./route')
    const res = await POST(
      makeRequest({ sessionId: 'no-such-session', userMessage: 'hi' }, { 'Idempotency-Key': 'k2' })
    )
    expect(res.status).toBe(404)
  })

  it('다른 유저 세션 → 404', async () => {
    const other = await prisma.user.create({ data: { email: `other-${Date.now()}@example.com` } })
    const otherSession = await prisma.learningSession.create({ data: { userId: other.id } })
    const { POST } = await import('./route')
    const res = await POST(
      makeRequest({ sessionId: otherSession.id, userMessage: 'hi' }, { 'Idempotency-Key': 'k3' })
    )
    expect(res.status).toBe(404)
    await prisma.user.delete({ where: { id: other.id } }).catch(() => {})
  })
})

describe('POST /api/chat — 스트리밍', () => {
  it('새 세션 자동 생성 후 SSE 스트림', async () => {
    mockStream(['안녕', '하세요'])
    const { POST } = await import('./route')
    const res = await POST(makeRequest({ userMessage: '안녕?' }, { 'Idempotency-Key': 'stream-1' }))

    expect(res.headers.get('content-type')).toContain('text/event-stream')
    const events = await readSseEvents(res)

    const accepted = events.find((e) => e.event === 'accepted')
    expect(accepted).toBeDefined()

    const deltas = events.filter((e) => e.event === 'delta')
    expect(deltas.length).toBe(2)

    const completed = events.find((e) => e.event === 'completed')
    expect(completed).toBeDefined()
    // Answer completion never starts extraction; user explicitly requests graph preparation.
    expect((completed!.data as { extractionId: unknown }).extractionId).toBeNull()
    expect(await prisma.extraction.count({ where: { userId: testUser.id } })).toBe(0)
  })

  it('기존 세션에 메시지 추가', async () => {
    mockStream(['답변'])
    const { POST } = await import('./route')
    const res = await POST(
      makeRequest(
        { sessionId: testSession.id, userMessage: '질문' },
        { 'Idempotency-Key': 'stream-2' }
      )
    )
    const events = await readSseEvents(res)
    const accepted = events.find((e) => e.event === 'accepted')
    expect((accepted!.data as { sessionId: string }).sessionId).toBe(testSession.id)
  })

  it('메시지가 DB에 저장됨', async () => {
    mockStream(['결과'])
    const { POST } = await import('./route')
    const res = await POST(
      makeRequest(
        { sessionId: testSession.id, userMessage: '저장 테스트' },
        { 'Idempotency-Key': 'save-1' }
      )
    )
    await readSseEvents(res) // 스트림 완료 대기

    const msgs = await prisma.message.findMany({ where: { sessionId: testSession.id } })
    expect(msgs.some((m) => m.role === 'user' && m.content === '저장 테스트')).toBe(true)
    expect(msgs.some((m) => m.role === 'assistant' && m.content === '결과')).toBe(true)
  })

  it('멱등성: 같은 키 재호출 → 200 JSON replayed', async () => {
    mockStream(['첫 답변'])
    const { POST } = await import('./route')
    const r1 = await POST(
      makeRequest(
        { sessionId: testSession.id, userMessage: '질문' },
        { 'Idempotency-Key': 'replay-k' }
      )
    )
    await readSseEvents(r1) // consume stream

    // 재호출
    const r2 = await POST(
      makeRequest(
        { sessionId: testSession.id, userMessage: '질문' },
        { 'Idempotency-Key': 'replay-k' }
      )
    )
    expect(r2.headers.get('content-type')).toContain('application/json')
    const j2 = await r2.json()
    expect(j2.replayed).toBe(true)
    expect(j2.data.status).toBe('completed')
  })

  it('동시 생성 제한: 진행 중이면 409', async () => {
    // 활성 generation 수동 생성
    const gen = await prisma.generation.create({
      data: {
        sessionId: testSession.id,
        userId: testUser.id,
        userMessageId: 'x',
        status: 'streaming',
      },
    })
    await prisma.learningSession.update({
      where: { id: testSession.id },
      data: { activeGenerationId: gen.id },
    })

    const { POST } = await import('./route')
    const res = await POST(
      makeRequest(
        { sessionId: testSession.id, userMessage: '동시' },
        { 'Idempotency-Key': 'concurrent' }
      )
    )
    expect(res.status).toBe(409)
    const j = await res.json()
    expect(j.code).toBe('GENERATION_IN_PROGRESS')
  })
})

describe('POST /api/chat — 재시도', () => {
  it('failed generation 재시도 성공', async () => {
    const userMsg = await prisma.message.create({
      data: { sessionId: testSession.id, role: 'user', content: '재시도 질문' },
    })
    const failedGen = await prisma.generation.create({
      data: {
        sessionId: testSession.id,
        userId: testUser.id,
        userMessageId: userMsg.id,
        status: 'failed',
        errorCode: 'AI_UNAVAILABLE',
      },
    })

    mockStream(['재시도 답변'])
    const { POST } = await import('./route')
    const res = await POST(
      makeRequest(
        { sessionId: testSession.id, retryOfGenerationId: failedGen.id },
        { 'Idempotency-Key': 'retry-1' }
      )
    )
    const events = await readSseEvents(res)
    expect(events.find((e) => e.event === 'completed')).toBeDefined()

    // 사용자 메시지 중복 저장 방지 확인
    const userMsgs = await prisma.message.findMany({
      where: { sessionId: testSession.id, role: 'user' },
    })
    expect(userMsgs.length).toBe(1)
  })

  it('completed generation 재시도 → 422', async () => {
    const userMsg = await prisma.message.create({
      data: { sessionId: testSession.id, role: 'user', content: '완료된 질문' },
    })
    const completedGen = await prisma.generation.create({
      data: {
        sessionId: testSession.id,
        userId: testUser.id,
        userMessageId: userMsg.id,
        status: 'completed',
      },
    })

    const { POST } = await import('./route')
    const res = await POST(
      makeRequest(
        { sessionId: testSession.id, retryOfGenerationId: completedGen.id },
        { 'Idempotency-Key': 'retry-invalid' }
      )
    )
    expect(res.status).toBe(422)
  })
})
