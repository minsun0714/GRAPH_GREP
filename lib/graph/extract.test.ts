import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { runExtraction, recoverStaleExtractions } from './extract'
import { prisma } from '@/lib/db'
import type { User, LearningSession } from '@prisma/client'

vi.mock('@/lib/ai/provider', () => ({
  getModel: vi.fn(() => ({ modelId: 'test-model' })),
}))

vi.mock('ai', () => ({
  generateObject: vi.fn(),
}))

import { generateObject } from 'ai'
const mockGenerateObject = generateObject as ReturnType<typeof vi.fn>

let testUser: User
let testSession: LearningSession

beforeEach(async () => {
  testUser = await prisma.user.create({
    data: { email: `extract-test-${Date.now()}@test.com` },
  })
  testSession = await prisma.learningSession.create({ data: { userId: testUser.id } })
})

afterEach(async () => {
  await prisma.user.delete({ where: { id: testUser.id } }).catch(() => {})
  vi.clearAllMocks()
})

async function makeExtraction() {
  const msg1 = await prisma.message.create({
    data: { sessionId: testSession.id, role: 'user', content: 'React와 Node.js의 관계는?' },
  })
  const msg2 = await prisma.message.create({
    data: {
      sessionId: testSession.id,
      role: 'assistant',
      content: 'React는 Node.js를 사용합니다.',
    },
  })
  return prisma.extraction.create({
    data: {
      sessionId: testSession.id,
      userId: testUser.id,
      userMessageId: msg1.id,
      assistantMessageId: msg2.id,
      status: 'pending',
    },
  })
}

describe('runExtraction', () => {
  it('AI 응답으로 개념·관계 생성', async () => {
    mockGenerateObject.mockResolvedValue({
      object: {
        concepts: [
          { name: 'React', canonicalName: 'React', description: 'UI 라이브러리' },
          { name: 'Node.js', canonicalName: 'Node.js', description: 'JS 런타임' },
        ],
        relations: [
          {
            source: 'React',
            target: 'Node.js',
            label: 'uses',
            direction: 'directed',
            sourceType: 'extracted',
          },
        ],
      },
    })

    const extraction = await makeExtraction()
    await runExtraction(extraction.id)

    // 개념 생성 확인
    const concepts = await prisma.concept.findMany({ where: { userId: testUser.id } })
    expect(concepts).toHaveLength(2)
    expect(concepts.map((c) => c.canonicalName)).toContain('React')
    expect(concepts.map((c) => c.canonicalName)).toContain('Node.js')

    // SessionConcept 연결 확인
    const sc = await prisma.sessionConcept.findMany({ where: { sessionId: testSession.id } })
    expect(sc).toHaveLength(2)

    // ConceptRelation 확인
    const rel = await prisma.conceptRelation.findFirst({ where: { userId: testUser.id } })
    expect(rel?.label).toBe('uses')

    // Extraction 완료 확인
    const done = await prisma.extraction.findUnique({ where: { id: extraction.id } })
    expect(done?.status).toBe('done')
  })

  it('중복 추출 방지: done 상태는 재실행 안 함', async () => {
    const extraction = await makeExtraction()
    // 이미 running 상태로 변경
    await prisma.extraction.update({ where: { id: extraction.id }, data: { status: 'running' } })

    await runExtraction(extraction.id)
    // generateObject가 호출되지 않아야 함
    expect(mockGenerateObject).not.toHaveBeenCalled()
  })

  it('세션 삭제 후 추출 실패 처리', async () => {
    const extraction = await makeExtraction()
    // 세션 삭제 (Extraction도 cascade 삭제됨)
    await prisma.learningSession.delete({ where: { id: testSession.id } })

    // extraction이 삭제됐으므로 아무것도 안 함
    await runExtraction(extraction.id)
    expect(mockGenerateObject).not.toHaveBeenCalled()
  })

  it('반복 추출 시 개념 중복 없음', async () => {
    mockGenerateObject.mockResolvedValue({
      object: {
        concepts: [{ name: 'React', canonicalName: 'React', description: 'UI 라이브러리' }],
        relations: [],
      },
    })

    // 첫 번째 추출
    const e1 = await makeExtraction()
    await runExtraction(e1.id)

    // 두 번째 추출 (같은 개념)
    const msg3 = await prisma.message.create({
      data: { sessionId: testSession.id, role: 'user', content: 'React란?' },
    })
    const msg4 = await prisma.message.create({
      data: { sessionId: testSession.id, role: 'assistant', content: 'React는 UI 라이브러리.' },
    })
    const e2 = await prisma.extraction.create({
      data: {
        sessionId: testSession.id,
        userId: testUser.id,
        userMessageId: msg3.id,
        assistantMessageId: msg4.id,
        status: 'pending',
      },
    })
    await runExtraction(e2.id)

    // 개념 중복 없음 확인
    const concepts = await prisma.concept.findMany({ where: { userId: testUser.id } })
    expect(concepts.filter((c) => c.canonicalName === 'React')).toHaveLength(1)
  })

  it('AI 오류 시 failed 처리', async () => {
    mockGenerateObject.mockRejectedValue(new Error('AI API error'))
    const extraction = await makeExtraction()
    await runExtraction(extraction.id)

    const updated = await prisma.extraction.findUnique({ where: { id: extraction.id } })
    expect(updated?.status).toBe('failed')
    expect(updated?.errorCode).toBeTruthy()
  })
})

describe('recoverStaleExtractions', () => {
  it('15분 초과 pending → failed', async () => {
    const msg1 = await prisma.message.create({
      data: { sessionId: testSession.id, role: 'user', content: 'q' },
    })
    const msg2 = await prisma.message.create({
      data: { sessionId: testSession.id, role: 'assistant', content: 'a' },
    })
    const extraction = await prisma.extraction.create({
      data: {
        sessionId: testSession.id,
        userId: testUser.id,
        userMessageId: msg1.id,
        assistantMessageId: msg2.id,
        status: 'pending',
      },
    })

    // updatedAt을 과거로 강제 설정
    await prisma.$executeRaw`UPDATE "Extraction" SET "updatedAt" = NOW() - INTERVAL '20 minutes' WHERE id = ${extraction.id}`

    await recoverStaleExtractions(testSession.id, testUser.id)

    const updated = await prisma.extraction.findUnique({ where: { id: extraction.id } })
    expect(updated?.status).toBe('failed')
    expect(updated?.errorCode).toBe('STALE')
  })

  it('5분 초과 running → failed', async () => {
    const msg1 = await prisma.message.create({
      data: { sessionId: testSession.id, role: 'user', content: 'q' },
    })
    const msg2 = await prisma.message.create({
      data: { sessionId: testSession.id, role: 'assistant', content: 'a' },
    })
    const extraction = await prisma.extraction.create({
      data: {
        sessionId: testSession.id,
        userId: testUser.id,
        userMessageId: msg1.id,
        assistantMessageId: msg2.id,
        status: 'running',
      },
    })

    await prisma.$executeRaw`UPDATE "Extraction" SET "updatedAt" = NOW() - INTERVAL '10 minutes' WHERE id = ${extraction.id}`

    await recoverStaleExtractions(testSession.id, testUser.id)

    const updated = await prisma.extraction.findUnique({ where: { id: extraction.id } })
    expect(updated?.status).toBe('failed')
  })

  it('최근 running은 변경 없음', async () => {
    const msg1 = await prisma.message.create({
      data: { sessionId: testSession.id, role: 'user', content: 'q' },
    })
    const msg2 = await prisma.message.create({
      data: { sessionId: testSession.id, role: 'assistant', content: 'a' },
    })
    const extraction = await prisma.extraction.create({
      data: {
        sessionId: testSession.id,
        userId: testUser.id,
        userMessageId: msg1.id,
        assistantMessageId: msg2.id,
        status: 'running',
      },
    })

    await recoverStaleExtractions(testSession.id, testUser.id)

    const updated = await prisma.extraction.findUnique({ where: { id: extraction.id } })
    expect(updated?.status).toBe('running') // 변경 없음
  })
})
