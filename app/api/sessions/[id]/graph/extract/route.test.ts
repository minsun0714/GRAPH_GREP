import { randomUUID } from 'node:crypto'
import { beforeEach, afterEach, it, expect, vi } from 'vitest'
import { prisma } from '@/lib/db'
import { auth } from '@/lib/auth'
import { POST } from './route'
vi.mock('@/lib/auth', () => ({ auth: vi.fn() }))
vi.mock('@vercel/functions', () => ({ waitUntil: vi.fn() }))
vi.mock('@/lib/graph/extract', () => ({
  runExtraction: vi.fn(async () => {}),
  recoverStaleExtractions: vi.fn(async () => {}),
}))
let userId: string
let sessionId: string
beforeEach(async () => {
  userId = (await prisma.user.create({ data: { email: `${randomUUID()}@test.invalid` } })).id
  sessionId = (await prisma.learningSession.create({ data: { userId } })).id
  vi.mocked(auth).mockResolvedValue({ user: { id: userId } } as never)
})
afterEach(async () => {
  await prisma.user.delete({ where: { id: userId } })
  vi.clearAllMocks()
})
async function pair(status = 'completed') {
  const user = await prisma.message.create({ data: { sessionId, role: 'user', content: 'React?' } })
  const assistant = await prisma.message.create({
    data: { sessionId, role: 'assistant', content: 'UI library' },
  })
  await prisma.generation.create({
    data: { userId, sessionId, userMessageId: user.id, assistantMessageId: assistant.id, status },
  })
  return assistant.id
}
const prepare = () =>
  POST(
    new Request('http://localhost/api/extract', {
      method: 'POST',
      headers: { Origin: 'http://localhost' },
    }),
    { params: Promise.resolve({ id: sessionId }) }
  )
it('registers completed pairs only and repeated/concurrent requests never duplicate jobs', async () => {
  const first = await pair()
  await pair('cancelled')
  expect(await prisma.extraction.count({ where: { userId } })).toBe(0)
  const results = await Promise.all([prepare(), prepare()])
  expect(results.every((r) => r.status === 202)).toBe(true)
  expect(await prisma.extraction.count({ where: { userId } })).toBe(1)
  await prisma.extraction.updateMany({ where: { userId }, data: { status: 'done' } })
  const second = await pair()
  await prepare()
  const jobs = await prisma.extraction.findMany({ where: { userId } })
  expect(jobs.map((j) => j.assistantMessageId).sort()).toEqual([first, second].sort())
  expect(jobs.find((j) => j.assistantMessageId === first)?.status).toBe('done')
})
it('does not retry failures implicitly when reflecting new conversation', async () => {
  await pair()
  await prepare()
  await prisma.extraction.updateMany({ where: { userId }, data: { status: 'failed' } })
  await prepare()
  expect((await prisma.extraction.findFirst({ where: { userId } }))?.status).toBe('failed')
})
it('rejects empty sessions and unauthorized access', async () => {
  expect((await prepare()).status).toBe(422)
  vi.mocked(auth).mockResolvedValue({ user: { id: 'other' } } as never)
  expect((await prepare()).status).toBe(404)
  vi.mocked(auth).mockResolvedValue(null as never)
  expect((await prepare()).status).toBe(401)
})
