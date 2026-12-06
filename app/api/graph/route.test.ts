import type { Prisma } from '@prisma/client'
import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@/lib/db'
import { auth } from '@/lib/auth'
import type { Graph } from '@/types/api'
import { GET } from './route'
import { DELETE as deleteWiki } from '@/app/api/wiki/[conceptId]/route'
import { computeWikiTarget, computeWikiTargetForNodes } from '@/lib/wiki/target'

vi.mock('@/lib/auth', () => ({ auth: vi.fn() }))
const mockAuth = vi.mocked(auth)
let userId: string
let otherId: string
let sessions: string[]
let ids: string[]

beforeEach(async () => {
  const user = await prisma.user.create({
    data: { email: `global-${randomUUID()}@example.invalid` },
  })
  const other = await prisma.user.create({
    data: { email: `other-${randomUUID()}@example.invalid` },
  })
  userId = user.id
  otherId = other.id
  sessions = []
  for (const title of ['React 대화', '웹 대화']) {
    const session = await prisma.learningSession.create({ data: { userId, title } })
    sessions.push(session.id)
  }
  ids = []
  for (const name of ['React', 'Browser', 'Preserved']) {
    const concept = await prisma.concept.create({
      data: { userId, savedAt: new Date(), canonicalName: name, description: `${name} 설명` },
    })
    ids.push(concept.id)
  }
  await prisma.sessionConcept.createMany({
    data: [
      { sessionId: sessions[0], conceptId: ids[0] },
      { sessionId: sessions[1], conceptId: ids[1] },
    ],
  })
  await prisma.conceptAlias.create({ data: { conceptId: ids[0], alias: '리액트' } })
  await prisma.concept.create({
    data: { userId: otherId, savedAt: new Date(), canonicalName: 'Private' },
  })
  mockAuth.mockResolvedValue({ user: { id: userId } } as never)
})
afterEach(async () => {
  await prisma.user.deleteMany({ where: { id: { in: [userId, otherId] } } })
  vi.resetAllMocks()
})
const request = (query = '') => new Request(`http://localhost/api/graph${query}`)
async function graph(query = ''): Promise<Graph> {
  const response = await GET(request(query))
  expect(response.status).toBe(200)
  expect(response.headers.get('Cache-Control')).toBe('no-store')
  return (await response.json()).data
}
async function relation(overrides: Partial<Prisma.ConceptRelationUncheckedCreateInput> = {}) {
  return prisma.conceptRelation.create({
    data: {
      userId,
      sourceConceptId: ids[0],
      targetConceptId: ids[1],
      label: 'uses',
      direction: 'directed',
      sourceType: 'extracted',
      savedAt: new Date(),
      sessionId: sessions[0],
      ...overrides,
    },
  })
}

describe('GET /api/graph — real PostgreSQL, mocked Auth.js only', () => {
  it('combines sessions, includes orphan/wiki-less concepts and isolates users', async () => {
    const result = await graph()
    expect(result.nodes.map(({ id }) => id).sort()).toEqual([...ids].sort())
    expect(result.nodes.every((node) => node.position === null && node.wikiTarget === null)).toBe(
      true
    )
    expect(result.extractions).toEqual([])
    mockAuth.mockResolvedValue({ user: { id: otherId } } as never)
    expect((await graph()).nodes.map(({ name }) => name)).toEqual(['Private'])
  })
  it('deduplicates display edges without losing direction, label or sourceType', async () => {
    await relation()
    await relation({ sessionId: sessions[1] })
    await relation({ sessionId: null })
    await relation({ sourceConceptId: ids[1], targetConceptId: ids[0] })
    await relation({ label: 'requires' })
    await relation({ sessionId: sessions[1], label: 'requires', sourceType: 'inferred' })
    const result = await graph()
    expect(result.edges).toHaveLength(4)
    expect(result.edges.filter(({ label }) => label === 'requires')).toHaveLength(2)
    expect(result.edges.find((edge) => edge.source === ids[1])?.target).toBe(ids[0])
    const first = result.edges.find((edge) => edge.label === 'uses' && edge.source === ids[0])
    await prisma.conceptRelation.deleteMany({ where: { userId, sessionId: sessions[0] } })
    expect((await graph()).edges.find((edge) => edge.label === 'uses')?.id).toBe(first?.id)
  })
  it('normalizes undirected endpoints even for noncanonical historical rows', async () => {
    await relation({ direction: 'undirected' })
    await relation({
      direction: 'undirected',
      sourceConceptId: ids[1],
      targetConceptId: ids[0],
      sessionId: sessions[1],
    })
    const result = await graph()
    expect(result.edges).toHaveLength(1)
    const ends = [ids[0], ids[1]].sort()
    expect([result.edges[0].source, result.edges[0].target]).toEqual(ends)
  })
  it('matches names and aliases case-insensitively, returns induced edges only', async () => {
    await relation()
    expect((await graph('?q=rEaCt')).nodes.map(({ id }) => id)).toEqual([ids[0]])
    expect((await graph(`?q=${encodeURIComponent(' 리액트 ')}`)).nodes.map(({ id }) => id)).toEqual(
      [ids[0]]
    )
    expect((await graph('?q=React')).edges).toEqual([])
    expect((await graph('?q=r')).edges).toHaveLength(1)
    expect((await graph('?q=missing')).nodes).toEqual([])
    expect((await graph('?q=%25')).nodes).toEqual([])
    expect((await graph('?q=%20')).nodes).toHaveLength(3)
  })
  it('preserves concepts and relations after deleting all source sessions', async () => {
    await relation()
    await prisma.learningSession.deleteMany({ where: { userId } })
    const result = await graph()
    expect(result.nodes).toHaveLength(3)
    expect(result.edges).toHaveLength(1)
  })
  it('revision is deterministic and detects content, aliases, sources and deletions', async () => {
    let revision = (await graph()).revision
    expect((await graph()).revision).toBe(revision)
    const changed = async () => {
      const next = (await graph()).revision
      expect(next).not.toBe(revision)
      revision = next
    }
    await prisma.concept.update({ where: { id: ids[0], userId }, data: { description: 'changed' } })
    await changed()
    await prisma.concept.update({
      where: { id: ids[0], userId },
      data: { canonicalName: 'React JS' },
    })
    await changed()
    await prisma.conceptAlias.create({ data: { conceptId: ids[0], alias: 'ReactJS' } })
    await changed()
    await prisma.learningSession.update({
      where: { id: sessions[0], userId },
      data: { title: 'new source title' },
    })
    await changed()
    await relation()
    await changed()
    await prisma.concept.delete({ where: { id: ids[0], userId } })
    await changed()
    expect((await graph()).edges).toEqual([])
  })
  it('does not merge distinct IDs by normalized name', async () => {
    await prisma.concept.create({ data: { userId, savedAt: new Date(), canonicalName: 'react' } })
    expect((await graph('?q=react')).nodes).toHaveLength(2)
  })
  it('does not leak malformed cross-owner relations', async () => {
    const foreign = await prisma.concept.findFirstOrThrow({ where: { userId: otherId } })
    await relation({ targetConceptId: foreign.id })
    await relation({ userId: otherId })
    expect((await graph()).edges).toEqual([])
  })
  it('rejects invalid input and checks authentication first, always no-store', async () => {
    for (const query of [`?q=${'a'.repeat(101)}`, '?q=a&q=b', '?limit=1', '?userId=other']) {
      const response = await GET(request(query))
      expect(response.status).toBe(400)
      expect(response.headers.get('Cache-Control')).toBe('no-store')
    }
    expect((await GET(request(`?q=${encodeURIComponent('😀'.repeat(100))}`))).status).toBe(200)
    mockAuth.mockResolvedValue(null as never)
    const response = await GET(request('?limit=1'))
    expect(response.status).toBe(401)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
  })
  it('returns a generic no-store error when authentication throws', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockAuth.mockRejectedValue(new Error('secret internal detail'))
    const response = await GET(request())
    expect(response.status).toBe(500)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(JSON.stringify(await response.json())).not.toContain('secret')
    log.mockRestore()
  })
  it('returns the complete snapshot beyond list API limits', async () => {
    await prisma.concept.createMany({
      data: Array.from({ length: 125 }, (_, index) => ({
        userId,
        savedAt: new Date(),
        canonicalName: `Scale ${index}`,
      })),
    })
    expect((await graph()).nodes).toHaveLength(128)
  })
})

describe('global graph wiki integration — actual DB and shared resolver', () => {
  it('uses the default section without borrowing a session and shares session-specific resolution', async () => {
    const before = await graph()
    const message = await prisma.message.create({
      data: { sessionId: sessions[0], role: 'assistant', content: 'source' },
    })
    const wiki = await prisma.wiki.create({
      data: {
        userId,
        conceptId: ids[0],
        sections: {
          create: [
            { stableKey: 'intro', heading: '기본', content: '기본 문단', order: 0 },
            {
              stableKey: 'context',
              heading: '출처',
              content: '출처 문단',
              order: 1,
              sources: { create: { sessionId: sessions[0], messageId: message.id } },
            },
          ],
        },
      },
    })
    const result = await graph()
    const target = result.nodes.find((node) => node.id === ids[0])?.wikiTarget
    expect(target).toEqual({
      conceptId: ids[0],
      wikiId: wiki.id,
      sectionKey: 'intro',
      reason: 'first-section',
    })
    expect(result.revision).not.toBe(before.revision)
    expect(target).toEqual(await computeWikiTarget({ userId, conceptId: ids[0] }))
    const contextual = await computeWikiTarget({
      userId,
      conceptId: ids[0],
      sessionId: sessions[0],
    })
    expect(contextual?.sectionKey).toBe('context')
    expect((await computeWikiTargetForNodes(userId, ids, sessions[0])).get(ids[0])).toEqual(
      contextual
    )
    expect((await computeWikiTargetForNodes(userId, ids)).get(ids[0])).toEqual(target)
    expect((await graph()).revision).toBe(result.revision)
  })
  it('hashes target changes before returning revision and preserves nodes/edges on wiki deletion', async () => {
    await relation()
    const wiki = await prisma.wiki.create({
      data: {
        userId,
        conceptId: ids[0],
        sections: {
          create: [
            { stableKey: 'a', heading: 'A', content: 'A', order: 0 },
            { stableKey: 'b', heading: 'B', content: 'B', order: 1 },
          ],
        },
      },
    })
    const before = await graph()
    await prisma.wikiSection.updateMany({
      where: { wikiId: wiki.id, stableKey: 'b', wiki: { userId } },
      data: { order: -1 },
    })
    const changed = await graph()
    expect(changed.nodes.find((node) => node.id === ids[0])?.wikiTarget?.sectionKey).toBe('b')
    expect(changed.revision).not.toBe(before.revision)
    const response = await deleteWiki(
      new Request(`http://localhost/api/wiki/${ids[0]}`, { method: 'DELETE' }),
      { params: Promise.resolve({ conceptId: ids[0] }) }
    )
    expect(response.status).toBe(204)
    const removed = await graph()
    expect(removed.revision).not.toBe(changed.revision)
    expect(removed.nodes.map(({ id }) => id)).toEqual(before.nodes.map(({ id }) => id))
    expect(removed.edges).toEqual(before.edges)
    expect(removed.nodes.find((node) => node.id === ids[0])?.wikiTarget).toBeNull()
  })
  it('retains orphan wiki/concepts/relations and removes global concept connections on deletion', async () => {
    await relation()
    const wiki = await prisma.wiki.create({
      data: {
        userId,
        conceptId: ids[0],
        sources: { create: { sessionId: sessions[0] } },
        sections: { create: { stableKey: 'intro', heading: '기본', content: '본문', order: 0 } },
      },
    })
    await prisma.learningSession.deleteMany({ where: { userId } })
    const orphan = await graph()
    expect(orphan.nodes).toHaveLength(3)
    expect(orphan.edges).toHaveLength(1)
    expect(orphan.nodes.find((node) => node.id === ids[0])?.wikiTarget?.wikiId).toBe(wiki.id)
    await prisma.concept.delete({ where: { id: ids[0], userId } })
    const removed = await graph()
    expect(removed.nodes).toHaveLength(2)
    expect(removed.edges).toEqual([])
  })
  it('isolates wiki targets, supports empty documents and deterministically breaks section ties', async () => {
    const foreign = await prisma.concept.findFirstOrThrow({ where: { userId: otherId } })
    await prisma.wiki.create({ data: { userId: otherId, conceptId: foreign.id } })
    const own = await prisma.wiki.create({ data: { userId, conceptId: ids[0] } })
    expect((await graph()).nodes.find((node) => node.id === ids[0])?.wikiTarget?.reason).toBe(
      'empty-document'
    )
    expect((await computeWikiTargetForNodes(userId, [foreign.id])).size).toBe(0)
    await prisma.wikiSection.createMany({
      data: ['b', 'a'].map((stableKey) => ({
        wikiId: own.id,
        stableKey,
        heading: stableKey,
        content: 'body',
        order: 0,
      })),
    })
    expect((await computeWikiTargetForNodes(userId, ids)).get(ids[0])?.sectionKey).toBe('a')
    expect((await computeWikiTarget({ userId, conceptId: ids[0] }))?.sectionKey).toBe('a')
  })
})
