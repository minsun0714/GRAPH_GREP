import { test, expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db'
const BASE = process.env.GRAPH_TEST_URL ?? 'http://localhost:3000'
test.use({ channel: 'chrome', viewport: { width: 1440, height: 1000 } })
async function chooseTopic(page: Page, name: string) {
  await page.getByRole('combobox', { name: '주제 선택' }).click()
  await page.getByRole('option', { name, exact: true }).click()
}
let userId: string, ids: string[], frontend: string, database: string
test.beforeEach(async ({ context }) => {
  userId = (
    await prisma.user.create({
      data: { email: `${randomUUID()}@topics.invalid`, name: '주제 탐색' },
    })
  ).id
  const token = randomUUID()
  await prisma.session.create({
    data: { userId, sessionToken: token, expires: new Date(Date.now() + 3600000) },
  })
  await context.addCookies([
    { name: 'authjs.session-token', value: token, url: BASE, httpOnly: true, sameSite: 'Lax' },
  ])
  ids = []
  for (const canonicalName of ['React', 'Cache', 'PostgreSQL'])
    ids.push(
      (
        await prisma.concept.create({
          data: {
            userId,
            canonicalName,
            savedAt: new Date(),
            tagStatus: 'completed',
            description: `${canonicalName}의 개념 설명`,
            wiki: {
              create: {
                userId,
                sections: {
                  create: {
                    heading: '개념',
                    content: '학습한 내용을 정리한 위키입니다.',
                    order: 0,
                  },
                },
              },
            },
          },
        })
      ).id
    )
  frontend = (
    await prisma.tag.create({
      data: {
        userId,
        name: '프론트엔드',
        normalizedName: '프론트엔드',
        concepts: { create: ids.slice(0, 2).map((conceptId) => ({ conceptId })) },
      },
    })
  ).id
  database = (
    await prisma.tag.create({
      data: {
        userId,
        name: '데이터베이스',
        normalizedName: '데이터베이스',
        concepts: { create: [{ conceptId: ids[1] }, { conceptId: ids[2] }] },
      },
    })
  ).id
})
test.afterEach(async () => {
  await prisma.user.delete({ where: { id: userId } })
})
test('automatic topics are direct filters, without editing, selection or another search', async ({
  page,
}) => {
  await page.goto(`${BASE}/graph`)
  const nodes = page.locator('.react-flow__node')
  await expect(nodes).toHaveCount(3)
  const topic = page.getByRole('navigation', { name: '주제별 보기' })
  await expect(topic.getByRole('combobox', { name: '주제 선택' })).toHaveText('전체 주제')
  await expect(page.getByRole('button', { name: /태그 편집|태그 관리|지식 선택/ })).toHaveCount(0)
  await expect(page.getByRole('checkbox')).toHaveCount(0)
  await expect(page.getByRole('searchbox')).toHaveCount(0)
  const react = page.getByTestId(`rf__node-${ids[0]}`)
  const position = await react.getAttribute('style')
  await page.screenshot({ path: '/tmp/topics-graph-desktop.png' })
  await chooseTopic(page, '프론트엔드')
  await expect(nodes).toHaveCount(2)
  await expect(react).toHaveAttribute('style', position!)
  await expect(page).toHaveURL(new RegExp(`tag=${frontend}`))
  await page.goBack()
  await expect(nodes).toHaveCount(3)
  await chooseTopic(page, '데이터베이스')
  await expect(nodes).toHaveCount(2)
  await page.reload()
  await expect(nodes).toHaveCount(2)
  await page.getByRole('link', { name: '내 위키', exact: true }).click()
  await expect(page).toHaveURL(/\/wiki(?:\?|$)/)
  await chooseTopic(page, '데이터베이스')
  const list = page.getByRole('region', { name: '내 위키 목록' })
  await expect(list.getByRole('button', { name: 'React', exact: true })).toHaveCount(0)
  await list.getByRole('button', { name: 'PostgreSQL', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/wiki/${ids[2]}.*tag=${database}`))
  await expect(page.getByRole('heading', { name: 'PostgreSQL', exact: true })).toBeVisible()
  await expect(page.getByText('학습한 내용을 정리한 위키입니다.', { exact: true })).toBeVisible()
  await expect(page.getByRole('list', { name: '위키 주제' })).toHaveText('데이터베이스')
  await expect(page.getByRole('list', { name: '위키 주제' }).getByRole('button')).toHaveCount(0)
  await expect(page.locator('[data-arrival]')).toHaveCount(0)
  await expect(page.getByLabel('위키 본문', { exact: true })).toBeFocused()
  await page.screenshot({ path: '/tmp/topics-wiki-desktop.png' })
  await expect(page.getByRole('searchbox')).toHaveCount(1)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: '위키 목록 열기' }).click()
  await expect(page.getByRole('navigation', { name: '주제별 보기' })).toBeVisible()
  await page.screenshot({ path: '/tmp/topics-wiki-mobile.png' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
test('existing unclassified knowledge is processed automatically with no user action', async ({
  page,
}) => {
  const fresh = await prisma.concept.create({
    data: { userId, canonicalName: 'TypeScript', savedAt: new Date() },
  })
  let calls = 0
  await page.route('**/api/tags/classify', async (route) => {
    calls++
    await prisma.conceptTag.create({ data: { conceptId: fresh.id, tagId: frontend } })
    await prisma.concept.update({ where: { id: fresh.id }, data: { tagStatus: 'completed' } })
    await route.fulfill({ status: 202, json: { accepted: 1 } })
  })
  await page.goto(`${BASE}/graph`)
  await expect.poll(() => calls).toBe(1)
  await chooseTopic(page, '프론트엔드')
  await expect(page.locator('.react-flow__node')).toHaveCount(3)
  await expect(
    page.getByRole('button', { name: /분류|태그 편집|태그 관리|지식 선택/ })
  ).toHaveCount(0)
})
test('live model automatically classifies existing knowledge on opening the graph', async ({
  page,
}) => {
  test.skip(process.env.RUN_LIVE_TAG_TEST !== '1', 'Opt-in: calls the configured model once.')
  test.setTimeout(100000)
  const fresh = await prisma.concept.create({
    data: {
      userId,
      canonicalName: 'HTTP',
      description: '브라우저와 서버 사이에서 요청과 응답을 주고받는 통신 프로토콜',
      savedAt: new Date(),
    },
  })
  await page.goto(`${BASE}/graph`)
  await expect
    .poll(
      async () => (await prisma.concept.findUniqueOrThrow({ where: { id: fresh.id } })).tagStatus,
      { timeout: 90000, intervals: [1000, 2000] }
    )
    .toBe('completed')
  expect(await prisma.conceptTag.count({ where: { conceptId: fresh.id } })).toBeGreaterThan(0)
})

test('topic select supports many topics, keyboard navigation and narrow screens', async ({
  page,
}) => {
  let reverse = false
  const extras = Array.from({ length: 12 }, (_, index) => ({
    id: `topic-${index}`,
    name: `추가 주제 ${index}`,
    count: 1,
  }))
  const topics = [
    { id: frontend, name: '프론트엔드', count: 2 },
    { id: database, name: '데이터베이스', count: 2 },
    ...extras,
  ]
  await page.route('**/api/tags', (route) =>
    route.fulfill({
      json: { data: reverse ? [...topics].reverse() : topics, pending: 0, remaining: 0, ready: 0 },
    })
  )
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${BASE}/graph`)
  const nav = page.getByRole('navigation', { name: '주제별 보기' })
  const control = nav.getByRole('combobox', { name: '주제 선택' })
  await chooseTopic(page, '추가 주제 11')
  await expect(control).toHaveText('추가 주제 11')
  await control.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('option', { name: '추가 주제 11', exact: true })).toHaveAttribute(
    'data-state',
    'checked'
  )
  const before = await page.getByRole('option').allTextContents()
  await page.keyboard.press('Escape')
  await expect(control).toBeFocused()
  reverse = true
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await control.click()
  await expect(page.getByRole('option')).toHaveText(before)
  await page.keyboard.press('Escape')
  await page.screenshot({ path: '/tmp/topics-overflow-mobile.png' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await chooseTopic(page, '전체 주제')
  await expect(page).not.toHaveURL(/tag=/)
  await expect(page.locator('.react-flow__node')).toHaveCount(3)
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.getByRole('link', { name: '내 위키', exact: true }).click()
  await expect(page).toHaveURL(/\/wiki(?:\?|$)/)
  await page.getByRole('combobox', { name: '주제 선택' }).click()
  await expect(page.getByRole('option', { name: '추가 주제 11', exact: true })).toBeVisible()
  await page.screenshot({ path: '/tmp/topics-overflow-wiki.png' })
})

test('wiki completion offers a direct link, marks unread results and does not repeat after refresh', async ({
  page,
}) => {
  const pending = {
    id: 'notice-job',
    conceptId: ids[0],
    sessionId: 'fixture-source',
    status: 'pending',
    result: null,
    wikiId: null,
    errorCode: null,
  }
  await page.addInitScript(
    ({ userId, pending }) => {
      if (!sessionStorage.getItem('notice-fixture-seeded')) {
        sessionStorage.setItem(`graphgrep:wiki-jobs:${userId}`, JSON.stringify([pending]))
        sessionStorage.setItem(
          `graphgrep:wiki-batches:${userId}`,
          JSON.stringify([
            {
              batchId: pending.id,
              jobs: [
                { jobId: pending.id, conceptId: pending.conceptId, sessionId: pending.sessionId },
              ],
              terminalResults: {},
              conceptNames: { [pending.conceptId]: 'React' },
            },
          ])
        )
        sessionStorage.setItem('notice-fixture-seeded', '1')
      }
    },
    { userId, pending }
  )
  await page.route('**/api/wiki-jobs/notice-job', (route) =>
    route.fulfill({ json: { data: { ...pending, status: 'completed', result: 'created' } } })
  )
  await page.goto(`${BASE}/graph`)
  const notice = page.getByRole('status').filter({ hasText: 'React 위키를 정리했어요.' })
  await expect(notice).toBeVisible()
  await page.getByRole('link', { name: '내 위키', exact: true }).click()
  await expect(page.getByText('새로 정리됨', { exact: true })).toBeVisible()
  await page.screenshot({ path: '/tmp/wiki-completion-desktop.png' })
  await notice.getByRole('button', { name: '보기', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/wiki/${ids[0]}$`))
  await expect(page.getByRole('heading', { name: 'React', exact: true })).toBeVisible()
  await expect(page.getByText('새로 정리됨', { exact: true })).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'React', exact: true })).toBeVisible()
  await expect(notice).toHaveCount(0)
})

test('wiki completion stays quiet for the document already being read', async ({ page }) => {
  const pending = {
    id: 'reading-notice',
    conceptId: ids[0],
    sessionId: 'fixture-source',
    status: 'pending',
    result: null,
    wikiId: null,
    errorCode: null,
  }
  await page.addInitScript(
    ({ userId, pending }) => {
      sessionStorage.setItem(`graphgrep:wiki-jobs:${userId}`, JSON.stringify([pending]))
      sessionStorage.setItem(
        `graphgrep:wiki-batches:${userId}`,
        JSON.stringify([
          {
            batchId: pending.id,
            jobs: [
              { jobId: pending.id, conceptId: pending.conceptId, sessionId: pending.sessionId },
            ],
            terminalResults: {},
            conceptNames: { [pending.conceptId]: 'React' },
          },
        ])
      )
    },
    { userId, pending }
  )
  let polled = false
  await page.route('**/api/wiki-jobs/reading-notice', (route) => {
    polled = true
    return route.fulfill({ json: { data: { ...pending, status: 'completed', result: 'updated' } } })
  })
  await page.goto(`${BASE}/wiki/${ids[0]}`)
  await expect.poll(() => polled).toBe(true)
  await expect(page.getByRole('heading', { name: 'React', exact: true })).toBeVisible()
  await expect(page.getByText('React 위키를 정리했어요.', { exact: true })).toHaveCount(0)
})

test('a partially failed batch announces once and keeps successful results discoverable on mobile', async ({
  page,
}) => {
  const jobs = ids.map((conceptId, index) => ({
    id: `batch-job-${index}`,
    conceptId,
    sessionId: 'fixture-source',
    status: 'pending',
    result: null,
    wikiId: null,
    errorCode: null,
  }))
  await page.addInitScript(
    ({ userId, jobs }) => {
      if (sessionStorage.getItem('batch-fixture-seeded')) return
      sessionStorage.setItem('batch-fixture-seeded', '1')
      sessionStorage.setItem(`graphgrep:wiki-jobs:${userId}`, JSON.stringify(jobs))
      sessionStorage.setItem(
        `graphgrep:wiki-batches:${userId}`,
        JSON.stringify([
          {
            batchId: 'mixed-batch',
            jobs: jobs.map((job) => ({
              jobId: job.id,
              conceptId: job.conceptId,
              sessionId: job.sessionId,
            })),
            terminalResults: {},
            conceptNames: Object.fromEntries(
              jobs.map((job, index) => [job.conceptId, ['React', 'Cache', 'PostgreSQL'][index]])
            ),
          },
        ])
      )
    },
    { userId, jobs }
  )
  await page.route('**/api/wiki-jobs/batch-job-*', (route) => {
    const index = Number(route.request().url().split('-').at(-1))
    return route.fulfill({
      json: {
        data: {
          ...jobs[index],
          status: index === 2 ? 'failed' : 'completed',
          result: index === 2 ? null : 'created',
          errorCode: index === 2 ? 'GENERATION_FAILED' : null,
        },
      },
    })
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${BASE}/graph`)
  const notice = page
    .getByRole('alert')
    .filter({ hasText: '위키 2개를 정리했어요. 1개는 완성하지 못했어요.' })
  await expect(notice).toBeVisible()
  await page.screenshot({ path: '/tmp/wiki-completion-mobile.png' })
  await notice.getByRole('button', { name: '보기', exact: true }).click()
  await expect(page).toHaveURL(`${BASE}/wiki`)
  await expect(page.getByText('새로 정리됨', { exact: true })).toHaveCount(2)
  await page.reload()
  await expect(page.getByText('새로 정리됨', { exact: true })).toHaveCount(2)
  await expect(notice).toHaveCount(0)
  expect(await prisma.wiki.count({ where: { userId } })).toBe(3)
})
