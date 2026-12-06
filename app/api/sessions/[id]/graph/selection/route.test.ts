vi.mock('@/lib/tags/classify', () => ({ scheduleTags: vi.fn(async () => 0) }))
import { randomUUID } from 'node:crypto'
import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import { prisma } from '@/lib/db'
import { auth } from '@/lib/auth'
import { getGlobalGraph } from '@/lib/graph/globalGraph'
import { PUT } from './route'
vi.mock('@/lib/wiki/generate', () => ({ runWikiJob: vi.fn(async () => {}) }))
vi.mock('@vercel/functions', () => ({ waitUntil: vi.fn() }))
vi.mock('@/lib/auth', () => ({ auth: vi.fn() }))
let userId: string
let sessionId: string
let ids: string[]
beforeEach(async () => {
  userId = (await prisma.user.create({ data: { email: `${randomUUID()}@test.invalid` } })).id
  sessionId = (await prisma.learningSession.create({ data: { userId } })).id
  ids = []
  for (const canonicalName of ['React', 'Browser', 'DNS']) {
    const concept = await prisma.concept.create({
      data: { userId, canonicalName, sessionConcepts: { create: { sessionId } } },
    })
    ids.push(concept.id)
  }
  await prisma.conceptRelation.createMany({
    data: [
      {
        userId,
        sessionId,
        sourceConceptId: ids[0],
        targetConceptId: ids[1],
        label: 'uses',
        direction: 'directed',
      },
      {
        userId,
        sessionId,
        sourceConceptId: ids[1],
        targetConceptId: ids[2],
        label: 'requires',
        direction: 'directed',
      },
    ],
  })
  vi.mocked(auth).mockResolvedValue({ user: { id: userId } } as never)
})
afterEach(async () => {
  await prisma.user.delete({ where: { id: userId } })
  vi.clearAllMocks()
})
const save = (conceptIds: string[]) =>
  PUT(
    new Request('http://localhost/api/selection', {
      method: 'PUT',
      headers: { Origin: 'http://localhost', 'Content-Type': 'application/json' },
      body: JSON.stringify({ conceptIds }),
    }),
    { params: Promise.resolve({ id: sessionId }) }
  )
it('keeps extracted concepts private to sessions until explicit selection; saves only selected edges', async () => {
  expect((await getGlobalGraph(userId, '')).nodes).toHaveLength(0)
  expect((await save(ids.slice(0, 2))).status).toBe(200)
  const graph = await getGlobalGraph(userId, '')
  expect(graph.nodes.map((n) => n.id).sort()).toEqual(ids.slice(0, 2).sort())
  expect(graph.edges).toHaveLength(1)
  await save(ids.slice(0, 2))
  expect((await getGlobalGraph(userId, '')).edges).toHaveLength(1)
  // Adding a new node includes its relation to an already saved node.
  await save([ids[2]])
  expect((await getGlobalGraph(userId, '')).edges).toHaveLength(2)
  await save([ids[1], ids[2]])
  expect((await getGlobalGraph(userId, '')).edges).toHaveLength(2)
  await prisma.learningSession.delete({ where: { id: sessionId } })
  expect((await getGlobalGraph(userId, '')).nodes).toHaveLength(3)
  expect((await getGlobalGraph(userId, '')).edges).toHaveLength(2)
})
it('rejects a selection not in the session atomically', async () => {
  const unrelated = await prisma.concept.create({ data: { userId, canonicalName: 'Unrelated' } })
  expect((await save([ids[0], unrelated.id])).status).toBe(404)
  expect((await getGlobalGraph(userId, '')).nodes).toHaveLength(0)
})
it('checks authentication and ownership', async () => {
  vi.mocked(auth).mockResolvedValue({ user: { id: 'other-user' } } as never)
  expect((await save(ids)).status).toBe(404)
  vi.mocked(auth).mockResolvedValue(null as never)
  expect((await save(ids)).status).toBe(401)
})

it('reflects new connections between saved nodes without selecting a disabled node', async () => {
  await save(ids)
  await prisma.conceptRelation.create({
    data: {
      userId,
      sessionId,
      sourceConceptId: ids[0],
      targetConceptId: ids[2],
      label: 'uses',
      direction: 'directed',
    },
  })
  expect((await getGlobalGraph(userId, '')).edges).toHaveLength(2)
  expect((await save([])).status).toBe(200)
  expect((await getGlobalGraph(userId, '')).edges).toHaveLength(3)
})

it('atomically registers one wiki job per concept and reuses it on repeated requests', async () => {
  const first = await save(ids)
  expect((await first.json()).data.jobs).toHaveLength(3)
  await Promise.all([save(ids), save(ids)])
  expect(await prisma.wikiJob.count({ where: { userId } })).toBe(3)
  await prisma.wikiJob.updateMany({
    where: { userId },
    data: { status: 'failed', errorCode: 'AI_GENERATION_FAILED' },
  })
  expect((await getGlobalGraph(userId, '')).nodes).toHaveLength(3)
  expect((await getGlobalGraph(userId, '')).edges).toHaveLength(2)
  await save(ids)
  expect(await prisma.wikiJob.count({ where: { userId } })).toBe(3)
})
it('does not regenerate an existing wiki when adopting its concept', async () => {
  await prisma.wiki.create({ data: { userId, conceptId: ids[0] } })
  await save([ids[0]])
  expect(await prisma.wikiJob.count({ where: { userId } })).toBe(0)
  expect((await getGlobalGraph(userId, '')).nodes).toHaveLength(1)
})
it('rolls back registered jobs and saved nodes when relation persistence fails', async () => {
  const transaction = prisma.$transaction.bind(prisma)
  const spy = vi.spyOn(prisma, '$transaction')
  spy.mockImplementationOnce(((callback: (tx: unknown) => Promise<unknown>) =>
    transaction(async (tx) => {
      return callback({
        ...tx,
        conceptRelation: {
          ...tx.conceptRelation,
          updateMany: async () => {
            throw new Error('simulated write failure')
          },
        },
      })
    })) as never)
  expect((await save(ids)).status).toBe(500)
  spy.mockRestore()
  expect(await prisma.wikiJob.count({ where: { userId } })).toBe(0)
  expect((await getGlobalGraph(userId, '')).nodes).toHaveLength(0)
})
