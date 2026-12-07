import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest'
import { filterSourceIds } from './generate'

// vi.mock은 hoisting 때문에 반드시 최상위에 위치해야 한다
vi.mock('ai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('ai')>()
  return { ...actual, generateObject: vi.fn() }
})
vi.mock('@/lib/ai/provider', () => ({ getModel: vi.fn().mockReturnValue('mock-model') }))

import { generateObject } from 'ai'
const mockGenerateObject = generateObject as ReturnType<typeof vi.fn>

// --- 단위 테스트: filterSourceIds (DB 불필요) ---

describe('filterSourceIds', () => {
  it('허용된 ID만 통과한다', () => {
    const allowed = new Set(['msg-1', 'msg-2'])
    expect(filterSourceIds(['msg-1', 'msg-2'], allowed)).toEqual(['msg-1', 'msg-2'])
  })

  it('stableKey UUID는 허용 목록에 없으므로 제거된다', () => {
    const fakeUuid = '87295d6c-0001-4000-8000-000000000001'
    const allowed = new Set(['msg-cuid-1'])
    expect(filterSourceIds([fakeUuid, 'msg-cuid-1'], allowed)).toEqual(['msg-cuid-1'])
  })

  it('모든 ID가 잘못됐으면 빈 배열을 반환한다', () => {
    const allowed = new Set(['msg-cuid-1'])
    expect(filterSourceIds(['bad-1', 'bad-2'], allowed)).toEqual([])
  })

  it('빈 입력은 빈 출력을 반환한다', () => {
    expect(filterSourceIds([], new Set(['msg-1']))).toEqual([])
  })

  it('허용 목록이 비어 있으면 모두 제거된다', () => {
    expect(filterSourceIds(['msg-1', 'msg-2'], new Set())).toEqual([])
  })

  it('중복 유효 ID는 첫 번째만 유지해 unique violation을 방지한다', () => {
    const allowed = new Set(['msg-1', 'msg-2'])
    expect(filterSourceIds(['msg-1', 'msg-2', 'msg-1'], allowed)).toEqual(['msg-1', 'msg-2'])
  })

  it('잘못된 ID와 중복이 혼재해도 유효+고유한 ID만 반환한다', () => {
    const fakeUuid = '87295d6c-0001-4000-8000-000000000001'
    const allowed = new Set(['msg-1'])
    expect(filterSourceIds([fakeUuid, 'msg-1', fakeUuid, 'msg-1'], allowed)).toEqual(['msg-1'])
  })
})

// --- 통합 테스트: runWikiJob (실제 DB 필요) ---
// DATABASE_URL 없는 환경에서는 skip. 로컬 실행 방법은 /tmp/graphgrep-quality-wiki-fix-ready 참고.

const hasDb = !!process.env.DATABASE_URL

describe.skipIf(!hasDb)('runWikiJob — 출처 ID 검증 통합 테스트', () => {
  let prisma: typeof import('@/lib/db').prisma
  let runWikiJob: typeof import('./generate').runWikiJob

  beforeAll(async () => {
    const dbMod = await import('@/lib/db')
    prisma = dbMod.prisma
    const genMod = await import('./generate')
    runWikiJob = genMod.runWikiJob
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  async function setup() {
    const ts = Date.now()
    const testUser = await prisma.user.create({ data: { email: `wiki-gen-${ts}@test.com` } })
    const otherUser = await prisma.user.create({
      data: { email: `wiki-gen-other-${ts}@test.com` },
    })
    const concept = await prisma.concept.create({
      data: { userId: testUser.id, canonicalName: 'Embedding' },
    })
    const session = await prisma.learningSession.create({
      data: { userId: testUser.id, title: 'Test Session' },
    })
    await prisma.message.create({
      data: { sessionId: session.id, role: 'user', content: 'What is embedding?' },
    })
    const assistantMsg = await prisma.message.create({
      data: {
        sessionId: session.id,
        role: 'assistant',
        content: 'Embedding maps tokens to dense vectors.',
      },
    })
    return { testUser, otherUser, concept, session, assistantMsg }
  }

  async function cleanup(...userIds: string[]) {
    for (const id of userIds) {
      await prisma.user.delete({ where: { id } }).catch(() => {})
    }
  }

  async function createPendingJob(userId: string, conceptId: string, sessionId: string) {
    return prisma.wikiJob.create({
      data: {
        userId,
        conceptId,
        sessionId,
        idempotencyKey: `test-${Date.now()}-${Math.random()}`,
      },
    })
  }

  it('유효한 assistantMsgId는 WikiSectionSource에 저장된다', async () => {
    const { testUser, concept, session, assistantMsg } = await setup()
    try {
      const job = await createPendingJob(testUser.id, concept.id, session.id)
      mockGenerateObject.mockResolvedValueOnce({
        object: {
          sections: [
            {
              heading: '개요',
              content: 'Embedding은 밀집 벡터다.',
              sourceMessageIds: [assistantMsg.id],
            },
          ],
        },
      })

      await runWikiJob(job.id)

      const updated = await prisma.wikiJob.findUnique({ where: { id: job.id } })
      expect(updated?.status).toBe('completed')
      expect(updated?.result).toBe('created')

      const sources = await prisma.wikiSectionSource.findMany({
        where: { messageId: assistantMsg.id, session: { userId: testUser.id } },
      })
      expect(sources).toHaveLength(1)
    } finally {
      await cleanup(testUser.id)
    }
  })

  it('stableKey UUID가 sourceMessageIds에 있으면 제거되고 위키 생성은 성공한다', async () => {
    const { testUser, concept, session, assistantMsg } = await setup()
    try {
      const fakeUuid = '87295d6c-0001-4000-8000-000000000001'
      const job = await createPendingJob(testUser.id, concept.id, session.id)
      mockGenerateObject.mockResolvedValueOnce({
        object: {
          sections: [
            {
              heading: '개요',
              content: 'Embedding.',
              sourceMessageIds: [fakeUuid, assistantMsg.id],
            },
          ],
        },
      })

      await runWikiJob(job.id)

      const updated = await prisma.wikiJob.findUnique({ where: { id: job.id } })
      expect(updated?.status).toBe('completed')

      // fakeUuid는 저장되지 않음
      const fakeSources = await prisma.wikiSectionSource.findMany({
        where: { messageId: fakeUuid, session: { userId: testUser.id } },
      })
      expect(fakeSources).toHaveLength(0)

      // 유효한 ID는 저장됨
      const validSources = await prisma.wikiSectionSource.findMany({
        where: { messageId: assistantMsg.id, session: { userId: testUser.id } },
      })
      expect(validSources).toHaveLength(1)
    } finally {
      await cleanup(testUser.id)
    }
  })

  it('중복 유효 ID가 있어도 WikiSectionSource unique violation 없이 성공한다', async () => {
    const { testUser, concept, session, assistantMsg } = await setup()
    try {
      const job = await createPendingJob(testUser.id, concept.id, session.id)
      mockGenerateObject.mockResolvedValueOnce({
        object: {
          sections: [
            {
              heading: '개요',
              content: 'Embedding.',
              // 같은 ID 두 번 — filterSourceIds가 중복 제거해야 함
              sourceMessageIds: [assistantMsg.id, assistantMsg.id],
            },
          ],
        },
      })

      await runWikiJob(job.id)

      const updated = await prisma.wikiJob.findUnique({ where: { id: job.id } })
      expect(updated?.status).toBe('completed')

      // 중복 제거 후 1개만 저장됨
      const sources = await prisma.wikiSectionSource.findMany({
        where: { messageId: assistantMsg.id, session: { userId: testUser.id } },
      })
      expect(sources).toHaveLength(1)
    } finally {
      await cleanup(testUser.id)
    }
  })

  it('모든 sourceMessageIds가 잘못된 ID여도 위키 생성은 성공한다(출처 없이)', async () => {
    const { testUser, concept, session } = await setup()
    try {
      const job = await createPendingJob(testUser.id, concept.id, session.id)
      mockGenerateObject.mockResolvedValueOnce({
        object: {
          sections: [
            {
              heading: '개요',
              content: 'Embedding.',
              sourceMessageIds: ['nonexistent-1', 'nonexistent-2'],
            },
          ],
        },
      })

      await runWikiJob(job.id)

      const updated = await prisma.wikiJob.findUnique({ where: { id: job.id } })
      expect(updated?.status).toBe('completed')

      const wiki = await prisma.wiki.findFirst({
        where: { conceptId: concept.id, userId: testUser.id },
      })
      expect(wiki).not.toBeNull()

      const sources = await prisma.wikiSectionSource.findMany({
        where: { wikiSection: { wiki: { userId: testUser.id } } },
      })
      expect(sources).toHaveLength(0)
    } finally {
      await cleanup(testUser.id)
    }
  })

  it('타 사용자 메시지 ID는 allowedIds 범위 밖이므로 제거된다', async () => {
    const { testUser, otherUser, concept, session, assistantMsg } = await setup()
    try {
      const otherSession = await prisma.learningSession.create({
        data: { userId: otherUser.id, title: 'Other Session' },
      })
      await prisma.message.create({
        data: { sessionId: otherSession.id, role: 'user', content: 'q' },
      })
      const otherMsg = await prisma.message.create({
        data: { sessionId: otherSession.id, role: 'assistant', content: 'a' },
      })

      const job = await createPendingJob(testUser.id, concept.id, session.id)
      mockGenerateObject.mockResolvedValueOnce({
        object: {
          sections: [
            {
              heading: '개요',
              content: 'Embedding.',
              sourceMessageIds: [otherMsg.id, assistantMsg.id],
            },
          ],
        },
      })

      await runWikiJob(job.id)

      const updated = await prisma.wikiJob.findUnique({ where: { id: job.id } })
      expect(updated?.status).toBe('completed')

      // 타 사용자 메시지는 testUser 세션의 allowedIds에 없으므로 미저장
      const otherSources = await prisma.wikiSectionSource.findMany({
        where: { messageId: otherMsg.id },
      })
      expect(otherSources).toHaveLength(0)
    } finally {
      await cleanup(testUser.id, otherUser.id)
    }
  })

  it('enhance 경로: stableKey를 sourceMessageIds로 반환해도 성공한다(핵심 회귀 방지)', async () => {
    const { testUser, concept } = await setup()
    try {
      // 기존 위키 생성
      const wiki = await prisma.wiki.create({
        data: { userId: testUser.id, conceptId: concept.id },
      })
      const section = await prisma.wikiSection.create({
        data: { wikiId: wiki.id, heading: '개요', content: '기존 내용.', order: 0 },
      })

      // 두 번째 세션
      const session2 = await prisma.learningSession.create({
        data: { userId: testUser.id, title: 'Session 2' },
      })
      await prisma.message.create({
        data: { sessionId: session2.id, role: 'user', content: 'Tell me about cosine.' },
      })
      const assistantMsg2 = await prisma.message.create({
        data: {
          sessionId: session2.id,
          role: 'assistant',
          content: 'Cosine similarity measures angle.',
        },
      })

      const job = await prisma.wikiJob.create({
        data: {
          userId: testUser.id,
          conceptId: concept.id,
          sessionId: session2.id,
          idempotencyKey: `enhance-${Date.now()}`,
        },
      })

      // 모델이 stableKey를 sourceMessageIds에 잘못 포함하는 버그 케이스 재현
      mockGenerateObject.mockResolvedValueOnce({
        object: {
          hasNewContent: true,
          sections: [
            {
              stableKey: section.stableKey,
              heading: '개요',
              content: '기존 내용 — 보완됨.',
              // stableKey UUID 오염: 수정 전에는 FK 위반 → Postgres 트랜잭션 abort → INTERNAL_ERROR
              sourceMessageIds: [section.stableKey, assistantMsg2.id],
            },
          ],
        },
      })

      await runWikiJob(job.id)

      const updated = await prisma.wikiJob.findUnique({ where: { id: job.id } })
      // 수정 전: INTERNAL_ERROR. 수정 후: completed
      expect(updated?.status).toBe('completed')
      expect(updated?.result).toBe('updated')
      expect(updated?.wikiId).toBe(wiki.id)

      // stableKey는 미저장
      const staleKeySources = await prisma.wikiSectionSource.findMany({
        where: { messageId: section.stableKey },
      })
      expect(staleKeySources).toHaveLength(0)

      // 유효한 assistantMsg2.id는 저장됨
      const validSources = await prisma.wikiSectionSource.findMany({
        where: { messageId: assistantMsg2.id, session: { userId: testUser.id } },
      })
      expect(validSources).toHaveLength(1)
    } finally {
      await cleanup(testUser.id)
    }
  })
})
