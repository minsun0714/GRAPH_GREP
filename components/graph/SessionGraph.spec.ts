import { test, expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db'
import type { Graph } from '@/hooks/graph/contracts'

const BASE = process.env.GRAPH_TEST_URL ?? 'http://localhost:3104'
test.use({ channel: 'chrome', viewport: { width: 1440, height: 1000 } })
let userId = ''
test.beforeEach(async ({ context }) => {
  const user = await prisma.user.create({
    data: { email: `graph-ui-${randomUUID()}@example.invalid`, name: '그래프 테스트' },
  })
  userId = user.id
  const token = randomUUID()
  await prisma.session.create({
    data: { userId, sessionToken: token, expires: new Date(Date.now() + 3600000) },
  })
  await context.addCookies([
    { name: 'authjs.session-token', value: token, url: BASE, httpOnly: true, sameSite: 'Lax' },
  ])
})
test.afterEach(async () => {
  if (userId) await prisma.user.delete({ where: { id: userId } })
})

/** Real Auth.js database session; chat/graph responses intercepted. No AI charges. */
async function fixture(page: Page) {
  const now = new Date().toISOString()
  const nodes = ['React', '상태', '컴포넌트'].map((name, index) => ({
    id: `c${index}`,
    name,
    description: `${name}의 설명`,
    position: null,
    wikiTarget: null,
  }))
  let fail = false,
    requests = 0,
    sent = false,
    retryCount = 0,
    patchCount = 0,
    deleteCount = 0
  const graph: Graph = { revision: '1', nodes: nodes.slice(0, 1), edges: [], extractions: [] }
  const session = (id: string) => ({
    id,
    title: id === 's1' ? 'React 학습' : '네트워크 학습',
    createdAt: now,
    updatedAt: now,
    activeGenerationId: null,
    lastGenerationId: sent && id === 's1' ? 'g' : null,
  })
  const extraction = {
    id: 'ext',
    sessionId: 's1',
    assistantMessageId: 'answer',
    status: 'running' as const,
    errorCode: null,
  }
  const complete = () => {
    graph.revision += 'd'
    graph.extractions = [{ ...extraction, status: fail ? 'failed' : 'done' }]
    if (!fail) {
      graph.nodes = nodes
      graph.edges = [
        {
          id: 'edge',
          source: 'c0',
          target: 'c1',
          label: 'uses',
          direction: 'directed',
          sourceType: 'extracted',
        },
        {
          id: 'edge2',
          source: 'c2',
          target: 'c0',
          label: 'part-of',
          direction: 'directed',
          sourceType: 'inferred',
        },
      ]
    }
  }
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    const method = route.request().method()
    if (path.startsWith('/api/auth/')) return route.continue()
    if (path === '/api/draft') return route.fulfill({ status: 404, json: { error: '없음' } })
    if (path === '/api/sessions')
      return route.fulfill({
        json: { data: ['s1', 's2'].map(session), page: { nextCursor: null } },
      })
    if (/\/sessions\/s[12]$/.test(path))
      return route.fulfill({ json: { data: session(path.split('/')[3]) } })
    if (path.endsWith('/messages'))
      return route.fulfill({
        json: {
          data: sent
            ? [
                {
                  id: 'question',
                  sessionId: 's1',
                  role: 'user',
                  content: 'React 상태를 설명해 줘',
                  createdAt: now,
                },
                {
                  id: 'answer',
                  sessionId: 's1',
                  role: 'assistant',
                  content: 'React는 상태로 화면을 갱신합니다.',
                  createdAt: now,
                },
              ]
            : [],
          page: { nextCursor: null },
        },
      })
    if (path.endsWith('/graph')) {
      requests++
      const data = path.includes('/s1/')
        ? graph
        : {
            revision: 's2',
            nodes: [{ ...nodes[0], id: 'dns', name: 'DNS' }],
            edges: [],
            extractions: [],
          }
      return route.fulfill({ json: { data } })
    }
    if (path === '/api/chat') {
      sent = true
      graph.revision += 'p'
      graph.extractions = [extraction]
      const events = [
        ['accepted', { sessionId: 's1', generationId: 'g', userMessageId: 'question' }],
        ['delta', { generationId: 'g', seq: 1, text: 'React는 상태로 화면을 갱신합니다.' }],
        ['completed', { generationId: 'g', assistantMessageId: 'answer', extractionId: 'ext' }],
      ]
      return route.fulfill({
        contentType: 'text/event-stream',
        body: events
          .map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          .join(''),
      })
    }
    if (path === '/api/generations/g')
      return route.fulfill({
        json: {
          data: {
            id: 'g',
            sessionId: 's1',
            userMessageId: 'question',
            assistantMessageId: 'answer',
            status: 'completed',
            errorCode: null,
            createdAt: now,
            updatedAt: now,
          },
        },
      })
    if (path === '/api/extractions/ext/retry') {
      expect(route.request().headers()['idempotency-key']).toMatch(/^[a-f0-9-]{36}$/)
      retryCount++
      fail = false
      graph.revision += 'retry'
      graph.extractions = [extraction]
      setTimeout(complete, 300)
      return route.fulfill({ status: 202, json: { data: extraction } })
    }
    if (path.startsWith('/api/wiki/'))
      return route.fulfill({ status: 404, json: { error: '위키 없음', code: 'WIKI_NOT_FOUND' } })
    if (path.startsWith('/api/concepts/')) {
      const id = path.split('/')[3],
        node = graph.nodes.find((n) => n.id === id)
      if (!node) return route.fulfill({ status: 404, json: { error: '없음' } })
      if (method === 'DELETE') {
        deleteCount++
        graph.nodes = graph.nodes.filter((n) => n.id !== id)
        graph.edges = graph.edges.filter((e) => e.source !== id && e.target !== id)
        graph.revision += 'del'
        return route.fulfill({ status: 204 })
      }
      if (method === 'PATCH') {
        patchCount++
        Object.assign(node, route.request().postDataJSON())
        graph.revision += 'edit'
      }
      return route.fulfill({ json: { data: { ...node, sources: [] } } })
    }
    return route.fulfill({ status: 404, json: { error: 'fixture endpoint missing' } })
  })
  return {
    complete,
    fail: () => {
      fail = true
    },
    requests: () => requests,
    retries: () => retryCount,
    patches: () => patchCount,
    deletes: () => deleteCount,
  }
}
const node = (page: Page, id: string) => page.locator(`.react-flow__node[data-id="${id}"]`)

test('question → completed answer → polling graph update; viewport preserved; switch and refresh restore', async ({
  page,
}) => {
  const mock = await fixture(page)
  await page.goto(`${BASE}/chat/s1`)
  await expect(node(page, 'c0')).toBeVisible()
  await page.getByRole('button', { name: '확대', exact: true }).click()
  const before = await page.locator('.react-flow__viewport').getAttribute('style')
  await page.getByRole('textbox', { name: '질문', exact: true }).fill('React 상태를 설명해 줘')
  await page.getByRole('button', { name: '전송', exact: true }).click()
  await expect(page.getByText('React는 상태로 화면을 갱신합니다.')).toBeVisible()
  await expect(page.getByText('대화에서 개념을 정리하고 있어요.', { exact: false })).toBeVisible()
  mock.complete()
  await expect(node(page, 'c1')).toBeVisible({ timeout: 7000 })
  expect(await page.locator('.react-flow__viewport').getAttribute('style')).toBe(before)
  await expect(page.locator('.react-flow__edge-text').filter({ hasText: '사용' })).toBeVisible()
  await page.getByRole('link', { name: '네트워크 학습' }).click()
  await expect(node(page, 'dns')).toBeVisible()
  await expect(node(page, 'c0')).toHaveCount(0)
  await page.getByRole('link', { name: 'React 학습' }).click()
  await expect(node(page, 'c1')).toBeVisible()
  expect(await page.locator('.react-flow__viewport').getAttribute('style')).toBe(before)
  await page.reload()
  await expect(node(page, 'c1')).toBeVisible()
  await page.getByRole('button', { name: '화면 맞춤' }).click()
  await page.screenshot({
    path: '.impeccable/review/desktop.png',
    fullPage: true,
    animations: 'disabled',
  })
})

test('extraction failure retains graph; manual retry recovers without blocking composer', async ({
  page,
}) => {
  const mock = await fixture(page)
  mock.fail()
  await page.goto(`${BASE}/chat/s1`)
  await expect(node(page, 'c0')).toBeVisible()
  await page.getByRole('textbox', { name: '질문', exact: true }).fill('React 상태를 설명해 줘')
  await page.getByRole('button', { name: '전송', exact: true }).click()
  await expect(page.getByText('React는 상태로 화면을 갱신합니다.')).toBeVisible()
  mock.complete()
  await expect(page.getByRole('button', { name: '추출 다시 시도' })).toBeVisible({ timeout: 7000 })
  await expect(node(page, 'c0')).toBeVisible()
  await expect(page.getByRole('textbox', { name: '질문', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: '추출 다시 시도' }).click()
  await expect(node(page, 'c1')).toBeVisible({ timeout: 7000 })
  expect(mock.retries()).toBe(1)
})

test('node selection has honest wiki absence; global edit/delete require confirmation', async ({
  page,
}) => {
  const mock = await fixture(page)
  await page.goto(`${BASE}/chat/s1`)
  await expect(node(page, 'c0')).toBeVisible()
  await node(page, 'c0').focus()
  await expect(node(page, 'c0')).toBeFocused()
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: '개념 정보 관리' }).click()
  await expect(page.getByText('아직 작성된 위키가 없어요.')).toBeVisible()
  await node(page, 'c0').focus()
  await page.keyboard.press('ArrowDown')
  const moved = await node(page, 'c0').evaluate(
    (element) => (element as HTMLElement).style.transform
  )
  await page.getByRole('link', { name: '네트워크 학습' }).click()
  await expect(node(page, 'dns')).toBeVisible()
  await page.getByRole('link', { name: 'React 학습' }).click()
  await expect(node(page, 'c0')).toBeVisible()
  expect(
    await node(page, 'c0').evaluate((element) => (element as HTMLElement).style.transform)
  ).toBe(moved)
  await node(page, 'c0').click()
  await page.getByRole('button', { name: '개념 정보 관리' }).click()
  await page.getByRole('button', { name: '개념 수정' }).click()
  await page.getByRole('textbox', { name: '개념명' }).fill('리액트')
  await expect(page.getByRole('button', { name: '모든 세션에 저장' })).toBeDisabled()
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: '모든 세션에 저장' }).click()
  await expect(node(page, 'c0')).toContainText('리액트')
  expect(mock.patches()).toBe(1)
  await page.getByRole('button', { name: '개념 삭제', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('되돌릴 수 없어요')
  await page.getByRole('button', { name: '취소', exact: true }).click()
  expect(mock.deletes()).toBe(0)
  await page.getByRole('button', { name: '개념 삭제', exact: true }).click()
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: '모든 세션에서 삭제' }).click()
  await expect(node(page, 'c0')).toHaveCount(0)
  expect(mock.deletes()).toBe(1)
})

test('mobile panel switching preserves question and suspends graph requests', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const mock = await fixture(page)
  await page.goto(`${BASE}/chat/s1`)
  await page.getByRole('textbox', { name: '질문', exact: true }).fill('보존할 질문')
  await page.getByRole('button', { name: '그래프', exact: true }).click()
  await expect(node(page, 'c0')).toBeVisible()
  await page.screenshot({
    path: '.impeccable/review/mobile.png',
    fullPage: true,
    animations: 'disabled',
  })
  const count = mock.requests()
  await page.getByRole('button', { name: '대화', exact: true }).click()
  await expect(page.getByRole('textbox', { name: '질문', exact: true })).toHaveValue('보존할 질문')
  await page.waitForTimeout(2200)
  expect(mock.requests()).toBe(count)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  )
})

test('hidden document stops active polling and visible immediately refreshes; read errors retain graph', async ({
  page,
}) => {
  const mock = await fixture(page)
  await page.goto(`${BASE}/chat/s1`)
  await expect(node(page, 'c0')).toBeVisible()
  await page.getByRole('textbox', { name: '질문', exact: true }).fill('React 상태를 설명해 줘')
  await page.getByRole('button', { name: '전송', exact: true }).click()
  await expect(page.getByText('대화에서 개념을 정리하고 있어요.', { exact: false })).toBeVisible()
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  const count = mock.requests()
  await page.waitForTimeout(2400)
  expect(mock.requests()).toBe(count)
  mock.complete()
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(node(page, 'c1')).toBeVisible({ timeout: 1500 })
  await page.route('**/api/sessions/s1/graph', (route) =>
    route.fulfill({ status: 503, json: { error: 'unavailable' } })
  )
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('button', { name: '그래프 다시 불러오기' })).toBeVisible()
  await expect(node(page, 'c0')).toBeVisible()
})

test('real API and DB: session graph restore, global concept update/delete (no AI)', async ({
  page,
}) => {
  const session = await prisma.learningSession.create({
    data: { userId, title: '실제 API 그래프 검증' },
  })
  const concept = await prisma.concept.create({
    data: {
      userId,
      canonicalName: 'API 검증 개념',
      description: '실제 DB에 저장된 개념',
      sessionConcepts: { create: { sessionId: session.id } },
    },
  })
  await page.goto(`${BASE}/chat/${session.id}`)
  await expect(node(page, concept.id)).toBeVisible({ timeout: 15000 })
  await node(page, concept.id).click()
  await page.getByRole('button', { name: '개념 정보 관리' }).click()
  await expect(page.getByText('아직 작성된 위키가 없어요.')).toBeVisible()
  await page.getByRole('button', { name: '개념 수정', exact: true }).click()
  await page.getByRole('textbox', { name: '설명', exact: true }).fill('실제 API로 수정한 설명')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: '모든 세션에 저장' }).click()
  await expect(
    page
      .getByRole('region', { name: '선택한 개념' })
      .getByRole('paragraph')
      .filter({ hasText: '실제 API로 수정한 설명' })
  ).toBeVisible()
  await page.reload()
  await node(page, concept.id).click()
  await page.getByRole('button', { name: '개념 정보 관리' }).click()
  await expect(
    page
      .getByRole('region', { name: '선택한 개념' })
      .getByRole('paragraph')
      .filter({ hasText: '실제 API로 수정한 설명' })
  ).toBeVisible()
  await page.getByRole('button', { name: '개념 삭제', exact: true }).click()
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: '모든 세션에서 삭제' }).click()
  await expect(node(page, concept.id)).toHaveCount(0)
  expect(await prisma.concept.findFirst({ where: { id: concept.id, userId } })).toBeNull()
})

test('initial graph loading stays separate from chat and first-use graph is empty', async ({
  page,
}) => {
  await fixture(page)
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/sessions/s1/graph', async (route) => {
    await gate
    await route.fallback()
  })
  await page.goto(`${BASE}/chat/s1`)
  await expect(page.getByRole('region', { name: '세션 그래프' })).not.toBeVisible()
  await expect(page.getByRole('textbox', { name: '질문', exact: true })).toBeEnabled()
  release()
  await expect(node(page, 'c0')).toBeVisible()
  await page
    .getByRole('complementary', { name: '대화 목록' })
    .getByRole('button', { name: '새 대화 시작', exact: true })
    .click()
  await expect(page.getByRole('region', { name: '세션 그래프' })).toHaveCount(0)
  await expect(node(page, 'c0')).toHaveCount(0)
})

test('adaptive hub and cycle layouts remain readable on desktop and mobile', async ({ page }) => {
  await fixture(page)
  const names = ['React', '컴포넌트', '상태', '렌더링', '이벤트']
  const graph: Graph = {
    revision: 'topology',
    extractions: [],
    nodes: names.map((name, i) => ({
      id: `t${i}`,
      name,
      description: '',
      wikiTarget: null,
      position: null,
    })),
    edges: names.slice(1).map((_, i) => ({
      id: `e${i}`,
      source: 't0',
      target: `t${i + 1}`,
      label: 'uses',
      direction: 'directed',
      sourceType: 'extracted',
    })),
  }
  await page.route('**/api/sessions/s1/graph', (route) => route.fulfill({ json: { data: graph } }))
  await page.goto(`${BASE}/chat/s1`)
  await expect(node(page, 't4')).toBeVisible()
  await page.screenshot({ path: '.impeccable/review/hub-desktop.png', animations: 'disabled' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await page.getByRole('button', { name: '그래프', exact: true }).click()
  await expect(node(page, 't4')).toBeVisible()
  await page.screenshot({ path: '.impeccable/review/hub-mobile.png', animations: 'disabled' })
  graph.nodes = graph.nodes.slice(0, 3)
  graph.edges = graph.nodes.map((n, i) => ({
    id: `e${i}`,
    source: n.id,
    target: `t${(i + 1) % 3}`,
    label: 'requires',
    direction: 'directed',
    sourceType: 'extracted',
  }))
  await page.reload()
  await page.getByRole('button', { name: '그래프', exact: true }).click()
  await expect(node(page, 't2')).toBeVisible()
  await page.screenshot({ path: '.impeccable/review/cycle-mobile.png', animations: 'disabled' })
})

test('empty graph hides panel until extraction creates nodes; sidebar toggle and send align right', async ({
  page,
}) => {
  await fixture(page)
  let ready = false
  await page.route('**/api/sessions/s1/graph', async (route) => {
    if (ready) return route.fallback()
    return route.fulfill({
      json: {
        data: {
          sessionId: 's1',
          revision: 'empty',
          nodes: [],
          edges: [],
          extractions: [
            {
              id: 'ext',
              sessionId: 's1',
              assistantMessageId: 'answer',
              status: 'running',
              errorCode: null,
            },
          ],
        },
      },
    })
  })
  await page.goto(`${BASE}/chat/s1`)
  await expect(page.getByRole('textbox', { name: '질문', exact: true })).toBeEnabled()
  await expect(page.getByRole('region', { name: '세션 그래프' })).not.toBeVisible()
  const sidebar = page.getByRole('complementary', { name: '대화 목록' })
  await expect(sidebar.getByRole('heading', { name: '대화 목록' })).toHaveCount(0)
  const side = await sidebar.boundingBox()
  const toggle = await page
    .getByRole('button', { name: '대화 목록 펼치기 또는 접기' })
    .boundingBox()
  if (!side || !toggle) throw new Error('Sidebar bounds missing')
  expect(toggle.x + toggle.width).toBeGreaterThan(side.x + side.width - 24)
  const newChat = await sidebar
    .getByRole('button', { name: '새 대화 시작', exact: true })
    .boundingBox()
  if (!newChat) throw new Error('New chat action missing')
  expect(newChat.y).toBeGreaterThan(toggle.y + toggle.height)
  expect(newChat.width).toBeGreaterThan(side.width - 30)

  const send = page.getByRole('button', { name: '전송', exact: true })
  const button = await send.boundingBox()
  const form = await page.locator('#conversation form').boundingBox()
  if (!button || !form) throw new Error('Composer bounds missing')
  expect(button.x + button.width).toBeGreaterThan(form.x + form.width - 25)
  await page.screenshot({ path: '/tmp/chat-empty-graph.png' })
  ready = true
  await expect(node(page, 'c0')).toBeVisible({ timeout: 7000 })
  await page.screenshot({ path: '/tmp/chat-generated-graph.png' })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByRole('button', { name: '그래프', exact: true })).toBeVisible()
  await page.screenshot({ path: '/tmp/chat-right-controls-mobile.png' })
})

test('empty graph extraction failure keeps retry in chat without opening the graph panel', async ({
  page,
}) => {
  const mock = await fixture(page)
  await page.route('**/api/sessions/s1/graph', async (route) => {
    if (mock.retries()) return route.fallback()
    return route.fulfill({
      json: {
        data: {
          sessionId: 's1',
          revision: 'empty-failed',
          nodes: [],
          edges: [],
          extractions: [
            {
              id: 'ext',
              sessionId: 's1',
              assistantMessageId: 'answer',
              status: 'failed',
              errorCode: 'EXTRACTION_FAILED',
            },
          ],
        },
      },
    })
  })
  await page.goto(`${BASE}/chat/s1`)
  await expect(page.getByRole('region', { name: '세션 그래프' })).not.toBeVisible()
  await page.getByRole('button', { name: '개념 정리 다시 시도', exact: true }).click()
  await expect(node(page, 'c0')).toBeVisible()
  expect(mock.retries()).toBe(1)
})
