import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db'

const BASE = process.env.GRAPH_TEST_URL ?? 'http://localhost:3106'
test.use({ channel: 'chrome', viewport: { width: 1440, height: 1000 } })
let userId: string
let sessionIds: string[]
let conceptIds: string[]

test.beforeEach(async ({ context }) => {
  const user = await prisma.user.create({
    data: { email: `global-ui-${randomUUID()}@example.invalid`, name: '그래프 테스트' },
  })
  userId = user.id
  sessionIds = []
  conceptIds = []
  for (const title of ['React 시작하기', '브라우저 알아보기']) {
    const session = await prisma.learningSession.create({ data: { userId, title } })
    sessionIds.push(session.id)
  }
  for (const name of ['React', 'Browser', '보존된 개념']) {
    const concept = await prisma.concept.create({
      data: { userId, canonicalName: name, description: `${name}의 개념 설명입니다.` },
    })
    conceptIds.push(concept.id)
  }
  await prisma.sessionConcept.createMany({
    data: [
      { sessionId: sessionIds[0], conceptId: conceptIds[0] },
      { sessionId: sessionIds[1], conceptId: conceptIds[1] },
    ],
  })
  await prisma.conceptAlias.create({ data: { conceptId: conceptIds[0], alias: '리액트' } })
  for (const sessionId of sessionIds) {
    await prisma.conceptRelation.create({
      data: {
        userId,
        sourceConceptId: conceptIds[0],
        targetConceptId: conceptIds[1],
        label: 'uses',
        direction: 'directed',
        sessionId,
      },
    })
  }
  const token = randomUUID()
  await prisma.session.create({
    data: { userId, sessionToken: token, expires: new Date(Date.now() + 3600000) },
  })
  await context.addCookies([
    { name: 'authjs.session-token', value: token, url: BASE, httpOnly: true, sameSite: 'Lax' },
  ])
})
test.afterEach(async () => {
  await prisma.user.delete({ where: { id: userId } })
})

test('real API: multi-session graph, alias search, keyboard selection, view preservation, source navigation', async ({
  page,
}) => {
  await page.goto(`${BASE}/graph`)
  await expect(page.getByText('3개 개념 · 1개 관계', { exact: true })).toBeVisible()
  const canvas = page.getByTestId('knowledge-graph')
  await expect(canvas.locator('.react-flow__node')).toHaveCount(3)
  await page.getByRole('button', { name: '확대', exact: true }).click()
  const viewport = canvas.locator('.react-flow__viewport')
  const bounds = await canvas.boundingBox()
  if (!bounds) throw new Error('Graph canvas has no bounds')
  const beforePan = await viewport.getAttribute('style')
  await page.mouse.move(bounds.x + 24, bounds.y + 124)
  await page.mouse.down()
  await page.mouse.move(bounds.x + 64, bounds.y + 154, { steps: 5 })
  await page.mouse.up()
  await expect(viewport).not.toHaveAttribute('style', beforePan ?? '')
  const transform = await viewport.getAttribute('style')
  const react = canvas.locator('.react-flow__node').filter({ hasText: 'React' })
  await react.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('region', { name: '선택한 개념' })).toContainText(
    'React의 개념 설명입니다.'
  )
  await expect(
    page.getByRole('region', { name: '선택한 개념' }).getByRole('link', { name: 'React 시작하기' })
  ).toBeVisible()
  expect(await viewport.getAttribute('style')).toBe(transform)
  if (!(await page.getByRole('searchbox', { name: '개념 검색' }).isVisible()))
    await page.getByRole('button', { name: /^개념 검색 열기/ }).click()
  await page.getByRole('searchbox', { name: '개념 검색' }).fill('리액트')
  await expect(page.getByText('1개 개념 · 0개 관계', { exact: true })).toBeVisible()
  expect(await viewport.getAttribute('style')).toBe(transform)
  if (!(await page.getByRole('searchbox', { name: '개념 검색' }).isVisible()))
    await page.getByRole('button', { name: /^개념 검색 열기/ }).click()
  await page.getByRole('searchbox', { name: '개념 검색' }).fill('없음')
  await expect(page.getByRole('heading', { name: '일치하는 개념이 없어요' })).toBeVisible()
  await page.getByRole('button', { name: '전체 개념 보기' }).click()
  await expect(canvas.locator('.react-flow__node')).toHaveCount(3)
  expect(await viewport.getAttribute('style')).toBe(transform)
  await Promise.all([
    page.waitForResponse(
      (response) => response.url().includes('/api/graph') && response.request().method() === 'GET'
    ),
    page.evaluate(() => window.dispatchEvent(new Event('focus'))),
  ])
  expect(await viewport.getAttribute('style')).toBe(transform)
  await page.screenshot({ path: 'test-results/global-desktop.png' })
  await page
    .getByRole('region', { name: '선택한 개념' })
    .getByRole('link', { name: 'React 시작하기' })
    .click()
  await expect(page).toHaveURL(`${BASE}/chat/${sessionIds[0]}`, { timeout: 15000 })
  await expect(page.getByRole('region', { name: '세션 그래프' })).toBeVisible()
  await page.getByRole('link', { name: '전체 그래프', exact: true }).click()
  await expect(page.getByRole('heading', { name: '전체 지식 그래프' })).toBeVisible()
  await page.reload()
  await expect(page.getByText('3개 개념 · 1개 관계', { exact: true })).toBeVisible()
})

test('real API: mobile selection, orphan sources, deletion refresh, empty state', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${BASE}/graph`)
  const canvas = page.getByTestId('knowledge-graph')
  await expect(canvas.locator('.react-flow__node')).toHaveCount(3)
  await canvas.locator('.react-flow__node').filter({ hasText: '보존된 개념' }).click()
  await expect(
    page.getByText('남아 있는 출처 대화가 없어요. 개념과 관계는 그래프에 보존돼요.')
  ).toBeVisible()
  await page.screenshot({ path: 'test-results/global-mobile.png' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  )
  await page.getByRole('button', { name: '선택 닫기' }).click()
  await prisma.learningSession.deleteMany({ where: { userId } })
  await Promise.all([
    page.waitForResponse(
      (response) => response.url().includes('/api/graph') && response.request().method() === 'GET'
    ),
    page.evaluate(() => window.dispatchEvent(new Event('focus'))),
  ])
  await expect(page.getByText('3개 개념 · 1개 관계', { exact: true })).toBeVisible()
  await prisma.concept.delete({ where: { id: conceptIds[0], userId } })
  await Promise.all([
    page.waitForResponse(
      (response) => response.url().includes('/api/graph') && response.request().method() === 'GET'
    ),
    page.evaluate(() => window.dispatchEvent(new Event('focus'))),
  ])
  await expect(page.getByText('2개 개념 · 0개 관계', { exact: true })).toBeVisible()
  await prisma.concept.deleteMany({ where: { userId } })
  await Promise.all([
    page.waitForResponse(
      (response) => response.url().includes('/api/graph') && response.request().method() === 'GET'
    ),
    page.evaluate(() => window.dispatchEvent(new Event('focus'))),
  ])
  await expect(page.getByRole('heading', { name: '아직 쌓인 개념이 없어요' })).toBeVisible()
  await expect(page.getByRole('complementary', { name: '대화 목록' })).toHaveCount(0)
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('link', { name: '대화', exact: true })
    .focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(`${BASE}/chat`)
})

test('mock fault injection only: initial loading, errors, retry, stale data and session expiry', async ({
  page,
}) => {
  let fail = true
  let status = 503
  await page.route('**/api/graph?*', async (route) => {
    if (fail) return route.fulfill({ status, json: { error: 'unavailable' } })
    return route.continue()
  })
  await page.goto(`${BASE}/graph`)
  await expect(
    page.getByRole('alert').filter({ hasText: '그래프를 불러오지 못했어요.' })
  ).toContainText('그래프를 불러오지 못했어요.')
  await expect(page.getByRole('heading', { name: '아직 쌓인 개념이 없어요' })).toHaveCount(0)
  fail = false
  await page.getByRole('button', { name: '다시 시도', exact: true }).click()
  await expect(page.getByText('3개 개념 · 1개 관계', { exact: true })).toBeVisible()
  fail = true
  await Promise.all([
    page.waitForResponse(
      (response) => response.url().includes('/api/graph') && response.request().method() === 'GET'
    ),
    page.evaluate(() => window.dispatchEvent(new Event('focus'))),
  ])
  await expect(page.getByText('마지막으로 불러온 결과를 표시하고 있어요.')).toBeVisible()
  await expect(page.getByTestId('knowledge-graph').locator('.react-flow__node')).toHaveCount(3)
  status = 401
  await page.getByRole('button', { name: '다시 시도', exact: true }).click()
  await expect(page.getByRole('link', { name: '다시 로그인' })).toHaveAttribute(
    'href',
    '/login?intent=restore&returnTo=%2Fgraph'
  )
})

test('real API: 300-node snapshot render/search/select measurement (no truncation)', async ({
  page,
}) => {
  await prisma.concept.createMany({
    data: Array.from({ length: 297 }, (_, index) => ({
      userId,
      canonicalName: `Concept ${index}`,
      description: '성능 검증 fixture',
    })),
  })
  const concepts = await prisma.concept.findMany({ where: { userId }, orderBy: { id: 'asc' } })
  await prisma.conceptRelation.createMany({
    data: concepts.slice(1).map((concept, index) => ({
      userId,
      sourceConceptId: concepts[index].id,
      targetConceptId: concept.id,
      label: 'requires',
      direction: 'directed',
      sourceType: 'extracted',
    })),
  })
  const start = Date.now()
  await page.goto(`${BASE}/graph`)
  await expect(page.getByTestId('knowledge-graph').locator('.react-flow__node')).toHaveCount(300)
  const renderMs = Date.now() - start
  const searchStart = Date.now()
  if (!(await page.getByRole('searchbox', { name: '개념 검색' }).isVisible()))
    await page.getByRole('button', { name: /^개념 검색 열기/ }).click()
  await page.getByRole('searchbox', { name: '개념 검색' }).fill('Concept 296')
  await expect(page.getByText('1개 개념 · 0개 관계', { exact: true })).toBeVisible()
  const searchMs = Date.now() - searchStart
  // Search does not move the camera. Explicit fit is available for off-screen matches.
  await page.getByRole('button', { name: '화면 맞춤', exact: true }).click()
  const selectionStart = Date.now()
  const node = page.getByTestId('knowledge-graph').locator('.react-flow__node')
  await node.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('region', { name: '선택한 개념' })).toContainText('Concept 296')
  console.log(
    JSON.stringify({
      nodes: 300,
      edges: 300,
      renderMs,
      searchMs,
      selectionMs: Date.now() - selectionStart,
      environment: 'local Next dev / PostgreSQL Docker / Chrome 1440x1000',
    })
  )
})

test('mock timing/fault injection: loading, stale search cancellation and detail retry', async ({
  page,
}) => {
  let release: () => void = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/graph?*', async (route) => {
    const query = new URL(route.request().url()).searchParams.get('q')
    if (!query) await held
    if (query === 'React') await new Promise((resolve) => setTimeout(resolve, 800))
    await route.continue()
  })
  await page.goto(`${BASE}/graph`)
  await expect(page.getByText('그래프를 불러오고 있어요…', { exact: true })).toBeVisible()
  release()
  await expect(page.getByText('3개 개념 · 1개 관계', { exact: true })).toBeVisible()
  if (!(await page.getByRole('searchbox', { name: '개념 검색' }).isVisible()))
    await page.getByRole('button', { name: /^개념 검색 열기/ }).click()
  await page.getByRole('searchbox', { name: '개념 검색' }).fill('React')
  await page.waitForRequest((request) => new URL(request.url()).searchParams.get('q') === 'React')
  if (!(await page.getByRole('searchbox', { name: '개념 검색' }).isVisible()))
    await page.getByRole('button', { name: /^개념 검색 열기/ }).click()
  await page.getByRole('searchbox', { name: '개념 검색' }).fill('Browser')
  await expect(page.getByTestId('knowledge-graph').locator('.react-flow__node')).toHaveText([
    'Browser',
  ])
  await page.waitForTimeout(900) // Deliberately settle the delayed, superseded response.
  await expect(page.getByTestId('knowledge-graph').locator('.react-flow__node')).toHaveText([
    'Browser',
  ])
  let failDetail = true
  await page.route('**/api/concepts/*', (route) =>
    failDetail ? route.fulfill({ status: 503, json: { error: 'unavailable' } }) : route.continue()
  )
  await page.getByRole('button', { name: '화면 맞춤', exact: true }).click()
  await page.getByTestId('knowledge-graph').locator('.react-flow__node').click()
  await expect(page.getByText('출처를 불러오지 못했어요. 다시 시도해 주세요.')).toBeVisible()
  failDetail = false
  await page.getByRole('button', { name: '출처 다시 불러오기' }).click()
  await expect(
    page
      .getByRole('region', { name: '선택한 개념' })
      .getByRole('link', { name: '브라우저 알아보기' })
  ).toBeVisible()
})

test('real HTTP: unauthenticated requests cannot read the graph', async ({ request }) => {
  // This independent request context has no browser Auth.js session cookie.
  const response = await request.get(`${BASE}/api/graph?q=React`)
  expect(response.status()).toBe(401)
  expect(response.headers()['cache-control']).toBe('no-store')
  expect(await response.json()).toMatchObject({ code: 'UNAUTHENTICATED' })
})
