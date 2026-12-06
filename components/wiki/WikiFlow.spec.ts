import { test, expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db'

const BASE = process.env.WIKI_TEST_URL ?? 'http://localhost:3159'
test.setTimeout(90000)
test.use({ channel: 'chrome', viewport: { width: 1440, height: 1000 } })
let userId = ''
test.beforeEach(async ({ context }) => {
  const user = await prisma.user.create({
    data: { email: `wiki-ui-${randomUUID()}@example.invalid`, name: '위키 테스트' },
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

/** Real authentication only. Chat/graph/wiki wire responses are an explicit mock adapter. No AI calls. */
async function fixture(page: Page, initial = false) {
  const now = new Date().toISOString()
  let exists = initial,
    sent = initial,
    failed = false,
    deletedSource = false,
    sourceNone = false,
    attempt = 0,
    polls = 0
  const source = { sessionId: 's1', sessionTitle: 'React 학습', messageId: 'answer' }
  const summary = { id: 'w1', conceptId: 'c1', title: 'React', updatedAt: now }
  const target = { conceptId: 'c1', wikiId: 'w1', sectionKey: 'state', reason: 'session-source' }
  const session = {
    id: 's1',
    title: 'React 학습',
    createdAt: now,
    updatedAt: now,
    activeGenerationId: null,
    lastGenerationId: null,
  }
  const answer = Array.from(
    { length: 30 },
    (_, i) => `문단 ${i + 1}. React 상태가 바뀌면 컴포넌트를 다시 렌더링합니다.`
  ).join('\n\n')
  const messages = [
    {
      id: 'question',
      sessionId: 's1',
      role: 'user',
      content: 'React 상태를 설명해 줘',
      createdAt: now,
    },
    { id: 'answer', sessionId: 's1', role: 'assistant', content: answer, createdAt: now },
  ]
  const job = (status: string) => ({
    id: `job-${attempt}`,
    conceptId: 'c1',
    sessionId: 's1',
    status,
    result: status === 'completed' ? 'created' : null,
    wikiId: status === 'completed' ? 'w1' : null,
    errorCode: status === 'failed' ? 'AI_UNAVAILABLE' : null,
  })
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url()),
      path = url.pathname,
      method = route.request().method()
    const data = (value: unknown) => route.fulfill({ json: { data: value } })
    if (path.startsWith('/api/auth/')) return route.continue()
    if (path === '/api/sessions')
      return route.fulfill({ json: { data: [session], page: { nextCursor: null } } })
    if (path === '/api/sessions/s1') return data(session)
    if (path.endsWith('/messages')) {
      if (deletedSource)
        return route.fulfill({ status: 404, json: { error: '없음', code: 'NOT_FOUND' } })
      return route.fulfill({ json: { data: sent ? messages : [], page: { nextCursor: null } } })
    }
    if (path.endsWith('/graph'))
      return data({
        revision: String(exists),
        nodes: sent
          ? [
              {
                id: 'c1',
                name: 'React',
                description: '상태로 UI를 표현하는 라이브러리입니다.',
                position: null,
                wikiTarget: exists ? target : null,
              },
            ]
          : [],
        edges: [],
        extractions: [],
      })
    if (path === '/api/concepts/c1')
      return data({
        id: 'c1',
        name: 'React',
        description: '상태로 UI를 표현하는 라이브러리입니다.',
        sources: [source],
        wikiTarget: exists ? target : null,
      })
    if (path === '/api/generations/g1')
      return data({
        id: 'g1',
        sessionId: 's1',
        userMessageId: 'question',
        assistantMessageId: 'answer',
        status: 'completed',
        errorCode: null,
        createdAt: now,
        updatedAt: now,
      })
    if (path === '/api/chat') {
      sent = true
      const events = [
        ['accepted', { sessionId: 's1', generationId: 'g1', userMessageId: 'question' }],
        ['delta', { generationId: 'g1', seq: 1, text: answer }],
        ['completed', { generationId: 'g1', assistantMessageId: 'answer', extractionId: null }],
      ]
      return route.fulfill({
        contentType: 'text/event-stream',
        body: events
          .map(([event, value]) => `event: ${event}\ndata: ${JSON.stringify(value)}\n\n`)
          .join(''),
      })
    }
    if (path === '/api/wiki') {
      const q = url.searchParams.get('q') ?? ''
      const rows = exists && (!q || q === 'React') ? [summary] : []
      if (!q && url.searchParams.has('cursor'))
        rows.splice(0, rows.length, { ...summary, id: 'w2', conceptId: 'c2', title: '상태' })
      return route.fulfill({
        json: {
          data: rows,
          page: { nextCursor: !q && !url.searchParams.has('cursor') && exists ? 'next' : null },
        },
      })
    }
    if (path === '/api/wiki/c1/generations') {
      expect(route.request().headers()['idempotency-key']).toBeTruthy()
      attempt++
      polls = 0
      return route.fulfill({ status: 202, json: { data: job('pending') } })
    }
    if (path.startsWith('/api/wiki-jobs/')) {
      polls++
      const status = polls === 1 ? 'running' : failed ? 'failed' : 'completed'
      if (status === 'completed') exists = true
      return data(job(status))
    }
    if (path === '/api/wiki/c1' && method === 'DELETE') {
      exists = false
      return route.fulfill({ status: 204 })
    }
    if (path === '/api/wiki/c1') {
      if (!exists)
        return route.fulfill({ status: 404, json: { error: '없음', code: 'WIKI_NOT_FOUND' } })
      expect(url.searchParams.has('sectionKey')).toBe(false)
      return data({
        ...summary,
        revision: String(attempt),
        target,
        sourceState: sourceNone ? 'none' : 'available',
        sources: sourceNone ? [] : [source],
        sections: [
          {
            id: 'sec1',
            stableKey: 'intro',
            heading: '개요',
            content: 'React 개요입니다.\n\n'.repeat(35),
            order: 0,
            sources: [],
          },
          {
            id: 'sec2',
            stableKey: 'state',
            heading: '상태와 렌더링',
            content: '상태를 바꾸면 화면을 다시 그려요. **중요한 개념**입니다.',
            order: 1,
            sources: sourceNone ? [] : [source],
          },
        ],
      })
    }
    return route.fulfill({ status: 404, json: { error: '없음', code: 'NOT_FOUND' } })
  })
  return {
    fail: (value: boolean) => {
      failed = value
    },
    deleteSource: () => {
      deletedSource = true
    },
    noSource: () => {
      sourceNone = true
    },
    attempts: () => attempt,
  }
}
async function selectNode(page: Page) {
  await page.locator('.react-flow__node').filter({ hasText: 'React' }).click()
}

test('question → node → generate → section → source → return preserves draft and scroll', async ({
  page,
}) => {
  await fixture(page)
  await page.goto(`${BASE}/chat/s1`)
  await page.getByRole('textbox', { name: '질문', exact: true }).fill('React 상태를 설명해 줘')
  await page.getByRole('button', { name: '전송', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toBeVisible()
  await page.getByRole('textbox', { name: '질문', exact: true }).fill('보내지 않은 질문')
  const scroll = page.getByLabel('대화 내용', { exact: true })
  await scroll.evaluate((element) => {
    element.scrollTop = 260
    element.dispatchEvent(new Event('scroll'))
  })
  await selectNode(page)
  await expect(page.getByText('상태로 UI를 표현하는 라이브러리입니다.')).toBeVisible()
  await page.getByRole('button', { name: '위키 만들기', exact: true }).click()
  await expect(
    page.getByText('대화를 바탕으로 위키를 정리하고 있어요.', { exact: false })
  ).toBeVisible()
  const section = page.getByRole('region', { name: '상태와 렌더링' })
  await expect(section).toBeFocused({ timeout: 15000 })
  await expect(section).toBeInViewport()
  await page.screenshot({ path: '/tmp/wiki-reader-desktop.png' })
  await page.getByRole('button', { name: '원본 대화 보기', exact: true }).click()
  await expect(page.getByRole('region', { name: '원본 대화 확인' })).toBeVisible()
  const continueChat = page.getByRole('link', { name: '‘React 학습’에서 이어 묻기', exact: true })
  await expect(continueChat).toBeVisible()
  await page.screenshot({ path: '/tmp/wiki-continue-chat.png' })
  await continueChat.click()
  await expect(page).toHaveURL(`${BASE}/chat/s1`)
  await expect(page.getByRole('textbox', { name: '질문', exact: true })).toBeFocused()
  await expect(page.getByRole('textbox', { name: '질문', exact: true })).toHaveValue(
    '보내지 않은 질문'
  )
  await expect.poll(() => scroll.evaluate((element) => element.scrollTop)).toBe(260)
  await selectNode(page)
  await expect(section).toBeFocused()
})

test('existing wiki opens directly, explicit update failure and retry, deleted source', async ({
  page,
}) => {
  const control = await fixture(page, true)
  await page.goto(`${BASE}/chat/s1`)
  await selectNode(page)
  await expect(page.getByRole('region', { name: '상태와 렌더링' })).toBeFocused()
  expect(control.attempts()).toBe(0)
  control.fail(true)
  await page.getByRole('button', { name: '위키 메뉴', exact: true }).click()
  await page.getByRole('menuitem', { name: '대화로 내용 보완하기' }).click()
  await page.getByRole('button', { name: '보완하기', exact: true }).click()
  await expect(page.getByRole('button', { name: '위키 다시 시도' })).toBeEnabled({ timeout: 15000 })
  await expect(page.getByText('상태를 바꾸면 화면을 다시 그려요.', { exact: false })).toBeVisible()
  control.fail(false)
  await page.getByRole('button', { name: '위키 다시 시도' }).click()
  await expect(page.getByText('위키 정리를 마쳤어요.')).toBeVisible({ timeout: 15000 })
  expect(control.attempts()).toBe(2)
  control.deleteSource()
  await page.getByRole('button', { name: '원본 대화 보기', exact: true }).click()
  await expect(
    page.getByText('출처 없음 · 원본 대화가 삭제되었어요.', { exact: false })
  ).toBeVisible()
  await expect(page.getByRole('link', { name: /에서 이어 묻기/ })).toHaveCount(0)
})

test('list, pagination, search, empty, delete confirmation and keyboard escape', async ({
  page,
}) => {
  await fixture(page, true)
  await page.goto(`${BASE}/chat/s1`)
  await page.getByRole('link', { name: '내 위키', exact: true }).click()
  await page.getByRole('button', { name: '위키 더 보기' }).click()
  await expect(page.getByRole('button', { name: /^상태$/ })).toBeVisible()
  await page.getByRole('searchbox', { name: '위키 검색' }).fill('없음')
  await page.getByRole('button', { name: '검색', exact: true }).click()
  await expect(page.getByText('검색 결과가 없어요')).toBeVisible()
  await page.getByRole('searchbox', { name: '위키 검색' }).fill('React')
  await page.getByRole('button', { name: '검색', exact: true }).click()
  await page.getByRole('button', { name: /^React$/ }).click()
  await page.getByRole('button', { name: '위키 메뉴', exact: true }).click()
  await page.getByRole('menuitem', { name: '위키 삭제', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await expect(page.getByRole('button', { name: '위키 메뉴', exact: true })).toBeFocused()
  await page.getByRole('button', { name: /^React$/ }).click()
  await page.getByRole('button', { name: '위키 메뉴', exact: true }).click()
  await page.getByRole('menuitem', { name: '위키 삭제', exact: true }).click()
  await page.getByRole('button', { name: '위키 삭제', exact: true }).click()
  await expect(page.getByRole('button', { name: /^React$/ })).toHaveCount(0)
})

test('mobile graph to direct reader, missing sources and no horizontal overflow', async ({
  page,
}) => {
  const control = await fixture(page, true)
  control.noSource()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${BASE}/chat/s1`)
  await page.getByRole('button', { name: '그래프', exact: true }).click()
  await selectNode(page)
  await expect(page.getByRole('region', { name: '상태와 렌더링' })).toBeInViewport()
  await expect(page.getByRole('button', { name: '원본 대화:', exact: false })).toHaveCount(0)
  await page.screenshot({ path: '/tmp/wiki-reader-mobile.png' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('link', { name: '대화', exact: true })
    .click()
  await expect(page.getByRole('textbox', { name: '질문', exact: true })).toBeVisible()
})

test('polling failure resumes the same job without another generation', async ({ page }) => {
  const control = await fixture(page, true)
  let failPoll = true
  await page.route('**/api/wiki-jobs/*', async (route) => {
    if (failPoll) return route.fulfill({ status: 503, json: { code: 'INTERNAL_ERROR' } })
    return route.fallback()
  })
  await page.goto(`${BASE}/chat/s1`)
  await selectNode(page)
  await page.getByRole('button', { name: '위키 메뉴', exact: true }).click()
  await page.getByRole('menuitem', { name: '대화로 내용 보완하기' }).click()
  await page.getByRole('button', { name: '보완하기', exact: true }).click()
  await expect(page.getByRole('button', { name: '상태 다시 확인' })).toBeVisible()
  expect(control.attempts()).toBe(1)
  await page.reload()
  await expect(page.getByRole('button', { name: '상태 다시 확인' })).toBeVisible()
  expect(control.attempts()).toBe(1)
  failPoll = false
  await page.getByRole('button', { name: '상태 다시 확인' }).click()
  await expect(page.getByText('위키 정리를 마쳤어요.')).toBeVisible({ timeout: 15000 })
  expect(control.attempts()).toBe(1)
})

test('list network failure retries, busy deletion preserves document until confirmed retry', async ({
  page,
}) => {
  await fixture(page, true)
  let failList = true,
    busyDelete = true
  await page.route(/\/api\/wiki\?/, async (route) => {
    if (failList) return route.fulfill({ status: 503, json: { code: 'INTERNAL_ERROR' } })
    return route.fallback()
  })
  await page.route('**/api/wiki/c1', async (route) => {
    if (route.request().method() === 'DELETE' && busyDelete)
      return route.fulfill({ status: 409, json: { code: 'RESOURCE_BUSY' } })
    return route.fallback()
  })
  await page.goto(`${BASE}/chat/s1`)
  await page.getByRole('link', { name: '내 위키', exact: true }).click()
  await expect(page.getByRole('button', { name: '목록 다시 불러오기' })).toBeVisible()
  failList = false
  await page.getByRole('button', { name: '목록 다시 불러오기' }).click()
  await page.getByRole('button', { name: /^React$/ }).click()
  await page.getByRole('button', { name: '위키 메뉴', exact: true }).click()
  await page.getByRole('menuitem', { name: '위키 삭제', exact: true }).click()
  await page.getByRole('button', { name: '위키 삭제', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('이 개념의 작업이 진행 중이에요.')
  busyDelete = false
  await page.getByRole('button', { name: '위키 삭제', exact: true }).click()
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await expect(page.getByRole('button', { name: /^React$/ })).toHaveCount(0)
})

test('return from the header source preserves wiki reading position and keyboard focus', async ({
  page,
}) => {
  await fixture(page, true)
  await page.goto(`${BASE}/chat/s1`)
  await selectNode(page)
  const reader = page.getByRole('region', { name: '위키 읽기' })
  await expect(page.getByRole('region', { name: '상태와 렌더링' })).toBeFocused()
  const scroll = page.getByLabel('위키 본문', { exact: true })
  await scroll.evaluate((element) => {
    element.scrollTop = element.scrollHeight
  })
  const top = await scroll.evaluate((element) => element.scrollTop)
  const source = reader.getByRole('button', { name: '원본 대화 보기', exact: true })
  await source.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('region', { name: '원본 대화 확인' })).toBeVisible()
  await expect(page.getByRole('button', { name: /돌아가기/ })).toHaveCount(0)
  const modal = page.getByRole('dialog', { name: 'React 학습', exact: true })
  await expect(modal).toBeVisible()
  const continueLink = modal.getByRole('link', { name: '‘React 학습’에서 이어 묻기' })
  await expect(continueLink).toBeVisible()
  expect((await continueLink.boundingBox())!.width).toBeGreaterThan(
    (await modal.boundingBox())!.width - 60
  )
  await page.screenshot({ path: '/tmp/wiki-source-title-close.png' })
  await page.getByRole('button', { name: '원본 대화 닫기' }).click()
  await expect(source).toBeFocused()
  await expect.poll(() => scroll.evaluate((element) => element.scrollTop)).toBe(top)
  await page.screenshot({ path: '/tmp/wiki-source-return-desktop.png' })
  await page.setViewportSize({ width: 390, height: 844 })
  await source.click()
  await expect(modal).toBeVisible()
  await expect(continueLink).toBeInViewport()
  await page.screenshot({ path: '/tmp/wiki-source-modal-mobile.png' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(modal).not.toBeVisible()
  await expect(source).toBeFocused()
})

test('generation continues to refresh the wiki list after leaving the document', async ({
  page,
}) => {
  const control = await fixture(page)
  await page.goto(`${BASE}/chat/s1`)
  await page.getByRole('textbox', { name: '질문', exact: true }).fill('React 상태를 설명해 줘')
  await page.getByRole('button', { name: '전송', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toBeVisible()
  await selectNode(page)
  await page.getByRole('button', { name: '위키 만들기', exact: true }).click()
  await expect(page).toHaveURL(/\/wiki\/c1/)
  await page.getByRole('link', { name: '내 위키', exact: true }).click()
  await expect(page.getByRole('button', { name: /^React$/ })).toBeVisible({ timeout: 15000 })
  expect(control.attempts()).toBe(1)
})
