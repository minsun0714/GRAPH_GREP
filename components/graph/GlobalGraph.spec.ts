import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db'

const BASE = process.env.GRAPH_TEST_URL ?? 'http://localhost:3106'
test.use({ channel: 'chrome', viewport: { width: 1440, height: 1000 } })
let userId: string
let sessionIds: string[]
let conceptIds: string[]

test.beforeEach(async ({ context }) => {
  // Graph/wiki regression tests do not call a live model for automatic topic backfill.
  await context.route('**/api/tags/classify', (route) =>
    route.fulfill({ status: 202, json: { accepted: 0 } })
  )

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
      data: {
        userId,
        savedAt: new Date(),
        canonicalName: name,
        description: `${name}의 개념 설명입니다.`,
      },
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
        savedAt: new Date(),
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
  await expect(page.locator('[data-concept-card]')).toContainText('React의 개념 설명입니다.')
  await expect(
    page.locator('[data-concept-card]').getByRole('combobox', { name: '정리할 대화' })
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
  await page.screenshot({ path: '/tmp/global-desktop.png' })
  await page.keyboard.press('Escape')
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
  await expect(page.getByText('연결된 대화가 없어 위키를 정리할 수 없어요.')).toBeVisible()
  await page.screenshot({ path: '/tmp/global-mobile.png' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  )
  await page.keyboard.press('Escape')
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
  await expect(page.getByRole('heading', { name: '아직 추가한 개념이 없어요' })).toBeVisible()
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
  await expect(page.getByRole('heading', { name: '아직 추가한 개념이 없어요' })).toHaveCount(0)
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
      savedAt: new Date(),
      canonicalName: `Concept ${index}`,
      description: '성능 검증 fixture',
    })),
  })
  const concepts = await prisma.concept.findMany({ where: { userId }, orderBy: { id: 'asc' } })
  await prisma.conceptRelation.createMany({
    data: concepts.slice(1).map((concept, index) => ({
      userId,
      savedAt: new Date(),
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
  await expect(page.locator('[data-concept-card]')).toContainText('Concept 296')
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
  await expect(page.locator('[data-concept-card]').getByRole('alert')).toBeVisible()
  failDetail = false
  await page.getByRole('button', { name: '다시 확인' }).click()
  await expect(
    page.locator('[data-concept-card]').getByRole('combobox', { name: '정리할 대화' })
  ).toBeVisible()
})

test('real HTTP: unauthenticated requests cannot read the graph', async ({ request }) => {
  // This independent request context has no browser Auth.js session cookie.
  const response = await request.get(`${BASE}/api/graph?q=React`)
  expect(response.status()).toBe(401)
  expect(response.headers()['cache-control']).toBe('no-store')
  expect(await response.json()).toMatchObject({ code: 'UNAUTHENTICATED' })
})

test('compact clusters use the canvas width and preserve dragged nodes on additions', async ({
  page,
}) => {
  const names = [
    'TypeScript',
    '타입 추론',
    '제네릭',
    '유니온 타입',
    'PostgreSQL',
    '인덱스',
    '트랜잭션',
    '정규화',
    '네트워크',
    'HTTP',
    'TCP',
    'DNS',
  ]
  const added: string[] = []
  for (const canonicalName of names) {
    const concept = await prisma.concept.create({
      data: { userId, canonicalName, savedAt: new Date() },
    })
    added.push(concept.id)
  }
  await prisma.conceptRelation.createMany({
    data: added
      .filter((_, i) => i % 4 !== 0)
      .map((id) => {
        const i = added.indexOf(id)
        return {
          userId,
          savedAt: new Date(),
          sourceConceptId: added[Math.floor(i / 4) * 4],
          targetConceptId: id,
          label: 'uses' as const,
          direction: 'directed' as const,
        }
      }),
  })
  await page.goto(`${BASE}/graph`)
  const all = page.locator('.react-flow__node')
  await expect(all).toHaveCount(15)
  await page.getByRole('button', { name: '화면 맞춤', exact: true }).click()
  const boxes = await all.evaluateAll((elements) =>
    elements.map((element) => {
      const box = element.getBoundingClientRect()
      return { x: box.x, y: box.y, right: box.right, bottom: box.bottom }
    })
  )
  const width = Math.max(...boxes.map((b) => b.right)) - Math.min(...boxes.map((b) => b.x))
  const height = Math.max(...boxes.map((b) => b.bottom)) - Math.min(...boxes.map((b) => b.y))
  expect(width / height).toBeGreaterThan(1)
  await page.screenshot({ path: '/tmp/global-clusters-desktop.png' })
  const first = all.filter({ hasText: 'TypeScript' })
  const before = await first.boundingBox()
  if (!before) throw new Error('Missing node')
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2)
  await page.mouse.down()
  await page.mouse.move(before.x + before.width / 2 + 70, before.y + before.height / 2 + 50, {
    steps: 8,
  })
  await page.mouse.up()
  const dragged = await first.getAttribute('style')
  const extra = await prisma.concept.create({
    data: { userId, canonicalName: '타입 가드', savedAt: new Date() },
  })
  await prisma.conceptRelation.create({
    data: {
      userId,
      savedAt: new Date(),
      sourceConceptId: added[0],
      targetConceptId: extra.id,
      label: 'uses',
      direction: 'directed',
    },
  })
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(all).toHaveCount(16)
  await expect(first).toHaveAttribute('style', dragged!)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await expect(all).toHaveCount(16)
  await page.getByRole('button', { name: '화면 맞춤', exact: true }).click()
  await page.screenshot({ path: '/tmp/global-clusters-mobile.png' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('node exploration highlights only direct neighbors and restores the full graph without moving nodes', async ({
  page,
}) => {
  const extra = await prisma.concept.create({
    data: { userId, canonicalName: '독립 이웃', savedAt: new Date() },
  })
  await prisma.conceptRelation.create({
    data: {
      userId,
      sessionId: sessionIds[0],
      sourceConceptId: conceptIds[2],
      targetConceptId: extra.id,
      label: 'requires',
      direction: 'directed',
      savedAt: new Date(),
    },
  })
  await page.goto(`${BASE}/graph`)
  const canvas = page.getByTestId('knowledge-graph')
  const react = page.getByTestId(`rf__node-${conceptIds[0]}`)
  const browser = page.getByTestId(`rf__node-${conceptIds[1]}`)
  const orphan = page.getByTestId(`rf__node-${conceptIds[2]}`)
  await expect(canvas.locator('.react-flow__node')).toHaveCount(4)
  await expect(canvas.locator('.react-flow__edge-text')).toHaveCount(0)
  const center = () =>
    react.evaluate((element) => {
      const box = element.getBoundingClientRect()
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    })
  const beforeCenter = await center()
  const neighborPosition = await browser.getAttribute('style')
  await react.focus()
  await page.keyboard.press('Enter')
  await expect(react).toHaveClass(/gg-node-related/)
  await expect(browser).toHaveClass(/gg-node-related/)
  await expect(orphan).toHaveClass(/gg-node-muted/)
  await expect(canvas.locator('.gg-relation-related')).toHaveCount(1)
  await expect(canvas.locator('.gg-relation-muted')).toHaveCount(1)
  await expect(canvas.locator('.react-flow__edge-text')).toHaveText('사용')
  await expect(react.locator('[data-concept-card]')).toBeVisible()
  await expect.poll(async () => Math.abs((await center()).x - beforeCenter.x)).toBeLessThan(1)
  await expect.poll(async () => Math.abs((await center()).y - beforeCenter.y)).toBeLessThan(1)
  await expect(browser).toHaveAttribute('style', neighborPosition!)
  await page.screenshot({ path: '/tmp/graph-neighbors-desktop.png' })
  await page.keyboard.press('Escape')
  await expect(canvas.locator('.gg-node-muted')).toHaveCount(0)
  await expect(canvas.locator('.react-flow__edge-text')).toHaveCount(0)
  await orphan.focus()
  await page.keyboard.press('Enter')
  await expect(react).toHaveClass(/gg-node-muted/)
  await expect(canvas.locator('.react-flow__edge-text')).toHaveText('필요')
  await canvas.locator('.react-flow__pane').click({ position: { x: 12, y: 110 } })
  await expect(canvas.locator('.gg-node-muted')).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await react.focus()
  await page.keyboard.press('Enter')
  await expect(orphan).toHaveClass(/gg-node-muted/)
  await page.screenshot({ path: '/tmp/graph-neighbors-mobile.png' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
