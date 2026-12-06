import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db'
import { generateObject } from 'ai'
import { auth } from '@/lib/auth'
import { enqueueTags, runTag, recoverTags } from './classify'
import { getGlobalGraph } from '@/lib/graph/globalGraph'
import { GET as listWiki } from '@/app/api/wiki/route'
import { GET as topics } from '@/app/api/tags/route'
import { POST as classify } from '@/app/api/tags/classify/route'
vi.mock('ai', () => ({ generateObject: vi.fn() }))
vi.mock('@/lib/ai/provider', () => ({ getModel: vi.fn(() => 'test-model') }))
vi.mock('@/lib/auth', () => ({ auth: vi.fn() }))
vi.mock('@vercel/functions', () => ({ waitUntil: vi.fn() }))
let userId: string, ids: string[]
beforeEach(async () => {
  userId = (await prisma.user.create({ data: { email: `${randomUUID()}@auto-tags.invalid` } })).id
  ids = []
  for (const canonicalName of ['React', 'Cache', 'PostgreSQL'])
    ids.push(
      (
        await prisma.concept.create({
          data: { userId, canonicalName, savedAt: new Date(), wiki: { create: { userId } } },
        })
      ).id
    )
  vi.mocked(auth).mockResolvedValue({ user: { id: userId } } as never)
  vi.mocked(generateObject).mockResolvedValue({ object: { tags: ['프론트엔드'] } } as never)
})
afterEach(async () => {
  await prisma.user.delete({ where: { id: userId } })
  vi.clearAllMocks()
})
it('claims each concept once and reuses the same normalized vocabulary across parallel workers', async () => {
  const existing = await prisma.tag.create({
    data: { userId, name: '프론트엔드', normalizedName: '프론트엔드' },
  })
  const jobs = (await Promise.all([enqueueTags(userId), enqueueTags(userId)])).flat()
  expect(jobs).toHaveLength(3)
  await Promise.all(jobs.flatMap((job) => [runTag(job.id, job.token), runTag(job.id, job.token)]))
  expect(generateObject).toHaveBeenCalledTimes(3)
  expect(await prisma.tag.count({ where: { userId } })).toBe(1)
  expect(await prisma.conceptTag.count({ where: { tagId: existing.id } })).toBe(3)
  expect(await enqueueTags(userId)).toHaveLength(0)
})
it('automatically retries failures with backoff and a cap without touching wiki or knowledge', async () => {
  vi.mocked(generateObject).mockRejectedValue(new Error('AI unavailable'))
  for (let attempt = 1; attempt <= 3; attempt++) {
    const [job] = await enqueueTags(userId, [ids[0]])
    await runTag(job.id, job.token)
    const concept = await prisma.concept.findUniqueOrThrow({ where: { id: ids[0] } })
    expect(concept.tagStatus).toBe('failed')
    expect(concept.tagAttempts).toBe(attempt)
    expect(await enqueueTags(userId, [ids[0]])).toHaveLength(0)
    await prisma.concept.update({ where: { id: ids[0] }, data: { tagUpdatedAt: new Date(0) } })
  }
  expect(await enqueueTags(userId, [ids[0]])).toHaveLength(0)
  expect(await prisma.wiki.count({ where: { userId } })).toBe(3)
  expect(await prisma.concept.count({ where: { userId } })).toBe(3)
})
it('recovers interrupted work and fences off late results after a retry', async () => {
  let resolve!: (value: never) => void
  vi.mocked(generateObject).mockImplementationOnce(
    () =>
      new Promise((done) => {
        resolve = done
      }) as never
  )
  const [first] = await enqueueTags(userId, [ids[0]])
  const pending = runTag(first.id, first.token)
  await vi.waitFor(() => expect(generateObject).toHaveBeenCalled())
  await prisma.concept.update({ where: { id: ids[0] }, data: { tagUpdatedAt: new Date(0) } })
  await recoverTags(userId)
  await prisma.concept.update({ where: { id: ids[0] }, data: { tagUpdatedAt: new Date(0) } })
  const [retry] = await enqueueTags(userId, [ids[0]])
  await runTag(retry.id, retry.token)
  resolve({ object: { tags: ['오래된 태그'] } } as never)
  await pending
  expect(await prisma.tag.count({ where: { userId, name: '오래된 태그' } })).toBe(0)
  expect((await prisma.concept.findUniqueOrThrow({ where: { id: ids[0] } })).tagStatus).toBe(
    'completed'
  )
})
it('uses the same topic in graph and wiki, intersects search, and binds pagination to the topic', async () => {
  const tag = await prisma.tag.create({
    data: {
      userId,
      name: '프론트엔드',
      normalizedName: '프론트엔드',
      concepts: { create: ids.slice(0, 2).map((conceptId) => ({ conceptId })) },
    },
  })
  expect((await getGlobalGraph(userId, '', tag.id)).nodes).toHaveLength(2)
  expect((await getGlobalGraph(userId, 'React', tag.id)).nodes.map((n) => n.id)).toEqual([ids[0]])
  const request = (q: string) => new Request('http://localhost/api/wiki?' + q)
  const first = await (await listWiki(request(`limit=1&tag=${tag.id}`))).json()
  expect(first.data).toHaveLength(1)
  expect(first.page.nextCursor).toBeTruthy()
  expect((await listWiki(request(`cursor=${first.page.nextCursor}`))).status).toBe(400)
  const second = await (
    await listWiki(request(`tag=${tag.id}&cursor=${first.page.nextCursor}`))
  ).json()
  expect(second.data).toHaveLength(1)
  expect(second.data[0].id).not.toBe(first.data[0].id)
})
it('exposes only owned topics and requires same-origin authentication for background classification', async () => {
  const other = await prisma.user.create({ data: { email: `${randomUUID()}@other.invalid` } })
  try {
    const tag = await prisma.tag.create({
      data: { userId: other.id, name: '외부 태그', normalizedName: '외부 태그' },
    })
    expect((await (await topics()).json()).data).toEqual([])
    expect((await getGlobalGraph(userId, '', tag.id)).nodes).toHaveLength(0)
    expect(
      (
        await classify(
          new Request('http://localhost/api/tags/classify', {
            method: 'POST',
            headers: { Origin: 'https://evil.invalid' },
          })
        )
      ).status
    ).toBe(403)
    vi.mocked(auth).mockResolvedValue(null as never)
    expect((await topics()).status).toBe(401)
    expect(
      (
        await classify(
          new Request('http://localhost/api/tags/classify', {
            method: 'POST',
            headers: { Origin: 'http://localhost' },
          })
        )
      ).status
    ).toBe(401)
    expect(generateObject).not.toHaveBeenCalled()
  } finally {
    await prisma.user.delete({ where: { id: other.id } })
  }
})
it('synonym variant reuses existing tag without creating a duplicate', async () => {
  // Simulates a user who already has '프런트엔드' stored from a previous classification.
  const existing = await prisma.tag.create({
    data: { userId, name: '프런트엔드', normalizedName: '프런트엔드' },
  })
  // AI returns the other synonym form '프론트엔드'
  vi.mocked(generateObject).mockResolvedValue({ object: { tags: ['프론트엔드'] } } as never)
  const [job] = await enqueueTags(userId, [ids[0]])
  await runTag(job.id, job.token)
  // No new tag should be created — synonym lookup must find existing '프런트엔드'
  expect(await prisma.tag.count({ where: { userId } })).toBe(1)
  expect(await prisma.conceptTag.count({ where: { tagId: existing.id } })).toBe(1)
})

it('bounds automatic backfill to eight concepts and excludes already classified/unsaved knowledge', async () => {
  await prisma.concept.createMany({
    data: Array.from({ length: 12 }, (_, i) => ({
      userId,
      canonicalName: `Concept ${i}`,
      savedAt: new Date(),
    })),
  })
  await prisma.concept.update({ where: { id: ids[0] }, data: { tagStatus: 'completed' } })
  expect(await enqueueTags(userId, [ids[0]])).toHaveLength(1)
  const unsaved = await prisma.concept.create({ data: { userId, canonicalName: 'Unsaved' } })
  const jobs = await enqueueTags(userId)
  expect(jobs).toHaveLength(8)
  expect(jobs.some((job) => job.id === unsaved.id)).toBe(false)
})
