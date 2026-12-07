import { test, expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db'
import type { Graph } from '@/types/api'

const BASE = process.env.GRAPH_TEST_URL ?? 'http://localhost:3161'
test.use({ channel: 'chrome', viewport: { width: 1440, height: 1000 } })
test.setTimeout(90000)
let userId = ''
let sessions: string[] = []
let messages: string[] = []
let concepts: string[] = []
test.beforeEach(async ({ context }) => {
  // The Next dev indicator overlays the mobile tab bar; it is not product UI.
  await context.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style')
      style.textContent = 'nextjs-portal { display: none !important; }'
      document.head.append(style)
    })
  })

  // Graph/wiki regression tests do not call a live model for automatic topic backfill.
  await context.route('**/api/tags/classify', (route) =>
    route.fulfill({ status: 202, json: { accepted: 0 } })
  )

  userId = (
    await prisma.user.create({
      data: { email: `global-wiki-${randomUUID()}@example.invalid`, name: '통합 검증' },
    })
  ).id
  const token = randomUUID()
  await prisma.session.create({
    data: { userId, sessionToken: token, expires: new Date(Date.now() + 3600000) },
  })
  await context.addCookies([
    { name: 'authjs.session-token', value: token, url: BASE, httpOnly: true, sameSite: 'Lax' },
  ])
  sessions = []
  messages = []
  concepts = []
  for (const title of ['첫 출처 대화', '선택할 출처 대화']) {
    const session = await prisma.learningSession.create({
      data: {
        userId,
        title,
        messages: { create: { role: 'assistant', content: `${title}에서 배운 내용입니다.` } },
      },
      include: { messages: true },
    })
    sessions.push(session.id)
    messages.push(session.messages[0].id)
  }
  for (const canonicalName of ['React', '새 개념', '출처 없는 개념']) {
    const concept = await prisma.concept.create({
      data: { userId, savedAt: new Date(), canonicalName, description: `${canonicalName}의 설명` },
    })
    concepts.push(concept.id)
  }
  await prisma.sessionConcept.createMany({
    data: [
      { conceptId: concepts[0], sessionId: sessions[0] },
      { conceptId: concepts[0], sessionId: sessions[1] },
      { conceptId: concepts[1], sessionId: sessions[1] },
    ],
  })
  await prisma.conceptRelation.create({
    data: {
      userId,
      savedAt: new Date(),
      sourceConceptId: concepts[0],
      targetConceptId: concepts[1],
      label: 'uses',
      direction: 'directed',
      sessionId: sessions[0],
    },
  })
  await prisma.wiki.create({
    data: {
      userId,
      conceptId: concepts[0],
      sources: { create: sessions.map((sessionId) => ({ sessionId })) },
      sections: {
        create: [
          {
            stableKey: 'intro',
            heading: '기본 문단',
            content: '전체 그래프의 기본 설명입니다.',
            order: 0,
            sources: { create: { sessionId: sessions[0], messageId: messages[0] } },
          },
          {
            stableKey: 'context',
            heading: '선택 출처 문단',
            content: '사용자가 선택한 출처에 맞는 설명입니다.',
            order: 1,
            sources: { create: { sessionId: sessions[1], messageId: messages[1] } },
          },
        ],
      },
    },
  })
})
test.afterEach(async () => {
  if (userId) await prisma.user.delete({ where: { id: userId } })
})
const node = (page: Page, index: number) => page.getByTestId(`rf__node-${concepts[index]}`)
const detail = (page: Page) => page.locator('[data-concept-card]')
async function snapshot(page: Page): Promise<Graph> {
  const response = await page.request.get(`${BASE}/api/graph`)
  expect(response.status()).toBe(200)
  return (await response.json()).data
}

test('real APIs: default and explicitly selected source targets, return and viewport preservation', async ({
  page,
}) => {
  const requests: URL[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname === `/api/wiki/${concepts[0]}`) requests.push(url)
  })
  await page.goto(`${BASE}/graph`)
  await expect(page.getByRole('complementary', { name: '대화 목록' })).toHaveCount(0)
  await expect(node(page, 0)).toBeVisible()
  await page.screenshot({ path: '/tmp/global-independent-desktop.png' })
  await page.getByRole('button', { name: '확대', exact: true }).click()
  const viewport = page.locator('.react-flow__viewport')
  const transform = await viewport.getAttribute('style')
  await node(page, 0).focus()
  await page.keyboard.press('Enter')
  if (await detail(page).isVisible())
    await detail(page).getByRole('button', { name: '위키 읽기', exact: true }).click()
  await expect(page.getByRole('region', { name: '기본 문단', exact: true })).toBeFocused()
  await expect(page.getByRole('region', { name: '기본 문단', exact: true })).toHaveAttribute(
    'data-arrival',
    'true'
  )
  await expect(page.getByRole('region', { name: '기본 문단', exact: true })).not.toHaveAttribute(
    'data-arrival',
    'true',
    { timeout: 4000 }
  )

  expect(requests.at(-1)?.searchParams.has('sessionId')).toBe(false)
  await expect(page).toHaveURL(new RegExp(`/wiki/${concepts[0]}`))
  await expect(node(page, 0)).toHaveCount(0)
  await page.goBack()
  await expect(node(page, 0)).toBeVisible()
  await expect(viewport).toHaveAttribute('style', transform ?? '')
  await detail(page).getByRole('button', { name: '위키 읽기', exact: true }).click()
  await page.getByRole('button', { name: '위키 메뉴', exact: true }).click()
  await page.getByRole('menuitem', { name: '다른 대화 기준으로 읽기' }).click()
  await page.getByRole('radio', { name: '선택할 출처 대화', exact: true }).check()
  await page.getByRole('button', { name: '관련 문단 보기' }).click()
  await expect(page.getByRole('region', { name: '선택 출처 문단', exact: true })).toBeFocused()
  expect(requests.at(-1)?.searchParams.get('sessionId')).toBe(sessions[1])
  await page.screenshot({ path: '/tmp/global-wiki-desktop.png' })
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('link', { name: '전체 그래프', exact: true })
    .click()
  // Selecting a wiki-less node retains source exploration.
  await node(page, 1).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('region', { name: '위키 읽기' })).toBeHidden()
  await expect(detail(page).locator('p').filter({ hasText: '새 개념의 설명' })).toBeVisible()
  await node(page, 0).focus()
  await page.keyboard.press('Enter')
  if (await detail(page).isVisible())
    await detail(page).getByRole('button', { name: '위키 읽기', exact: true }).click()
  await expect(page.getByRole('region', { name: '기본 문단', exact: true })).toBeFocused()
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('link', { name: '전체 그래프', exact: true })
    .click()
  await expect(viewport).toHaveAttribute('style', transform ?? '')
  if (!(await page.getByRole('searchbox', { name: '개념 검색' }).isVisible()))
    await page.getByRole('button', { name: /^개념 검색 열기/ }).click()
  await page.getByRole('searchbox', { name: '개념 검색' }).fill('React')
  await expect(page.getByText('1개 개념 · 0개 관계', { exact: true })).toBeVisible()
  await expect(viewport).toHaveAttribute('style', transform ?? '')
  await Promise.all([
    page.waitForResponse(
      (response) => response.url().includes('/api/graph') && response.request().method() === 'GET'
    ),
    page.evaluate(() => window.dispatchEvent(new Event('focus'))),
  ])
  await expect(viewport).toHaveAttribute('style', transform ?? '')
})

/** Only generation POST/status are simulated. Auth, graph, wiki reads/deletion and DB writes are real. No AI charge. */
test('simulated job completion refreshes real global targets/revision; real wiki delete preserves graph', async ({
  page,
}) => {
  let attempt = 0,
    polls = 0,
    applied = 0
  await page.route(`**/api/wiki/${concepts[1]}/generations`, async (route) => {
    expect(route.request().postDataJSON()).toEqual({ sessionId: sessions[1] })
    attempt++
    polls = 0
    await route.fulfill({ status: 202, json: { data: job('pending') } })
  })
  function job(status: string) {
    return {
      id: `simulated-job-${attempt}`,
      conceptId: concepts[1],
      sessionId: sessions[1],
      status,
      result: status === 'completed' ? (attempt === 1 ? 'created' : 'updated') : null,
      wikiId: null,
      errorCode: null,
    }
  }
  await page.route('**/api/wiki-jobs/simulated-job-*', async (route) => {
    polls++
    if (polls < 2) return route.fulfill({ json: { data: job('running') } })
    if (applied < attempt) {
      if (attempt === 1)
        await prisma.wiki.create({
          data: {
            userId,
            conceptId: concepts[1],
            sources: { create: { sessionId: sessions[1] } },
            sections: {
              create: {
                stableKey: 'created',
                heading: '생성된 문단',
                content: '작업 완료 fixture입니다.',
                order: 0,
                sources: { create: { sessionId: sessions[1], messageId: messages[1] } },
              },
            },
          },
        })
      else {
        const wiki = await prisma.wiki.findFirstOrThrow({
          where: { userId, conceptId: concepts[1] },
        })
        await prisma.wikiSection.create({
          data: {
            wikiId: wiki.id,
            stableKey: 'updated',
            heading: '보완된 기본 문단',
            content: '보완 완료 fixture입니다.',
            order: -1,
            sources: { create: { sessionId: sessions[1], messageId: messages[1] } },
          },
        })
      }
      applied = attempt
    }
    return route.fulfill({ json: { data: job('completed') } })
  })
  await page.goto(`${BASE}/graph`)
  const before = await snapshot(page)
  await node(page, 1).click()
  await expect(detail(page)).toContainText('새 개념의 설명')
  expect(attempt).toBe(0)
  await detail(page).getByRole('combobox', { name: '정리할 대화' }).selectOption(sessions[1])
  await detail(page).getByRole('button', { name: '위키 생성 재시도' }).click()
  await expect(detail(page).getByRole('button', { name: '위키 읽기', exact: true })).toBeVisible()
  await detail(page).getByRole('button', { name: '위키 읽기', exact: true }).click()
  await expect(page.getByRole('region', { name: '생성된 문단', exact: true })).toBeFocused()
  const created = await snapshot(page)
  expect(created.revision).not.toBe(before.revision)
  expect(created.nodes.find((item) => item.id === concepts[1])?.wikiTarget?.sectionKey).toBe(
    'created'
  )
  await page.getByRole('button', { name: '위키 메뉴', exact: true }).click()
  await page.getByRole('menuitem', { name: '대화로 내용 보완하기' }).click()
  await page.getByRole('combobox', { name: '출처 대화', exact: true }).click()
  await page.getByRole('option', { name: '선택할 출처 대화', exact: true }).click()
  await page.getByRole('button', { name: '보완하기', exact: true }).click()
  await expect(page.getByRole('region', { name: '보완된 기본 문단', exact: true })).toBeFocused()
  const updated = await snapshot(page)
  expect(updated.revision).not.toBe(created.revision)
  expect(updated.nodes.find((item) => item.id === concepts[1])?.wikiTarget?.sectionKey).toBe(
    'updated'
  )
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('link', { name: '내 위키', exact: true })
    .click()
  await page.getByRole('button', { name: '위키 메뉴', exact: true }).click()
  expect((await page.request.delete(`${BASE}/api/wiki/${concepts[1]}`)).status()).toBe(204)
  await page.getByRole('link', { name: '전체 그래프', exact: true }).click()
  await expect(detail(page).getByRole('button', { name: '위키 생성 재시도' })).toBeVisible()
  const deleted = await snapshot(page)
  expect(deleted.revision).not.toBe(updated.revision)
  expect(deleted.edges).toEqual(before.edges)
  expect(deleted.nodes.map((item) => item.id)).toEqual(before.nodes.map((item) => item.id))
  expect(deleted.nodes.find((item) => item.id === concepts[1])?.wikiTarget).toBeNull()
})

test('real APIs: source deletion leaves orphan concepts/relations/wiki; global concept deletion removes edges', async ({
  page,
}) => {
  await page.goto(`${BASE}/graph`)
  for (const sessionId of sessions)
    expect((await page.request.delete(`${BASE}/api/sessions/${sessionId}`)).status()).toBe(204)
  await Promise.all([
    page.waitForResponse(
      (response) => response.url().includes('/api/graph') && response.request().method() === 'GET'
    ),
    page.evaluate(() => window.dispatchEvent(new Event('focus'))),
  ])
  await expect(page.getByText('3개 개념 · 1개 관계', { exact: true })).toBeVisible()
  await node(page, 0).click()
  if (await detail(page).isVisible())
    await detail(page).getByRole('button', { name: '위키 읽기', exact: true }).click()
  await expect(page.getByRole('region', { name: '기본 문단', exact: true })).toBeFocused()
  await expect(page.getByRole('button', { name: '원본 대화 없음', exact: true })).toBeDisabled()
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('link', { name: '전체 그래프', exact: true })
    .click()
  await expect(detail(page).getByRole('button', { name: '위키 읽기', exact: true })).toBeVisible()
  expect((await page.request.delete(`${BASE}/api/concepts/${concepts[0]}`)).status()).toBe(204)
  await Promise.all([
    page.waitForResponse(
      (response) => response.url().includes('/api/graph') && response.request().method() === 'GET'
    ),
    page.evaluate(() => window.dispatchEvent(new Event('focus'))),
  ])
  await expect(page.getByText('2개 개념 · 0개 관계', { exact: true })).toBeVisible()
  await expect(node(page, 0)).toHaveCount(0)
  await node(page, 2).click()
  await expect(detail(page)).toContainText('출처 없는 개념의 설명')
})

test('mobile keyboard direct wiki, source-context choice and sidebar wiki list', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${BASE}/graph`)
  await expect(node(page, 0)).toBeVisible()
  await page.screenshot({ path: '/tmp/global-independent-mobile.png' })
  await node(page, 0).focus()
  await page.keyboard.press('Enter')
  if (await detail(page).isVisible())
    await detail(page).getByRole('button', { name: '위키 읽기', exact: true }).click()
  await expect(page.getByRole('region', { name: '기본 문단', exact: true })).toBeFocused()
  await expect(page.getByRole('region', { name: '기본 문단', exact: true })).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: '/tmp/global-wiki-mobile.png' })
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('link', { name: '전체 그래프', exact: true })
    .click()
  await detail(page).getByRole('button', { name: '위키 읽기', exact: true }).click()
  await page.getByRole('button', { name: '위키 메뉴', exact: true }).click()
  await page.getByRole('menuitem', { name: '다른 대화 기준으로 읽기' }).click()
  await page.getByRole('radio', { name: '선택할 출처 대화', exact: true }).check()
  await page.getByRole('button', { name: '관련 문단 보기' }).click()
  await expect(page.getByRole('region', { name: '선택 출처 문단', exact: true })).toBeFocused()
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('link', { name: '전체 그래프', exact: true })
    .click()
  await expect(page).toHaveURL(`${BASE}/graph`)
  await expect(page.getByRole('complementary', { name: '대화 목록' })).toHaveCount(0)
  await page.getByRole('link', { name: '내 위키', exact: true }).click()
  await page.getByRole('button', { name: '위키 목록 열기 또는 닫기', exact: true }).click()
  await expect(page.getByRole('heading', { name: '내 위키', exact: true, level: 2 })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('button', { name: /^개념 검색 열기/ })).toBeVisible()
})

test('standalone wiki URLs survive refresh; context selection is explicit; history and login recovery keep the destination', async ({
  page,
}) => {
  await page.goto(`${BASE}/wiki/${concepts[0]}`)
  if (await detail(page).isVisible())
    await detail(page).getByRole('button', { name: '위키 읽기', exact: true }).click()
  await expect(page.getByLabel('위키 본문', { exact: true })).toBeFocused()
  await expect(page.locator('[data-arrival]')).toHaveCount(0)
  await expect(page.getByRole('link', { name: '내 위키', exact: true })).toHaveAttribute(
    'aria-current',
    'page'
  )
  await expect(page.locator('.react-flow')).toHaveCount(0)
  await page.getByRole('button', { name: '위키 메뉴', exact: true }).click()
  await page.getByRole('menuitem', { name: '다른 대화 기준으로 읽기' }).click()
  await expect(page.getByRole('combobox', { name: '출처 대화', exact: true })).toHaveCount(0)
  await page.getByRole('radio', { name: '선택할 출처 대화', exact: true }).check()
  await page.screenshot({ path: '/tmp/wiki-source-choices.png' })
  await page.getByRole('button', { name: '관련 문단 보기' }).click()
  await expect(page).toHaveURL(new RegExp(`sessionId=${sessions[1]}`))
  await expect(page.getByRole('region', { name: '선택 출처 문단', exact: true })).toBeFocused()
  await page.reload()
  await expect(page.getByLabel('위키 본문', { exact: true })).toBeFocused()
  await expect(page.getByRole('region', { name: '선택 출처 문단', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '원본 대화 보기', exact: true }).click()
  await page
    .getByRole('region', { name: '원본 대화 선택' })
    .getByRole('button', { name: '선택할 출처 대화', exact: true })
    .click()
  await expect(page).toHaveURL(/sourceSessionId=/)
  await expect(page.getByRole('region', { name: '원본 대화 확인' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('region', { name: '원본 대화 확인' })).toHaveCount(0)
  await page.goForward()
  await expect(page.getByRole('region', { name: '원본 대화 확인' })).toBeVisible()
  const destination = `/wiki/${concepts[0]}?sessionId=${sessions[1]}`
  await page.goto(`${BASE}/login?intent=restore&returnTo=${encodeURIComponent(destination)}`)
  await expect(page).toHaveURL(`${BASE}${destination}`)
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('link', { name: '내 위키', exact: true })
    .click()
  await page.getByRole('searchbox', { name: '위키 검색' }).fill('React')
  await page.getByRole('button', { name: '검색', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/wiki/${concepts[0]}.*[?&]q=React`))
  await page.reload()
  await expect(page.getByRole('searchbox', { name: '위키 검색' })).toHaveValue('React')
  await page.getByRole('button', { name: /^React$/ }).click()
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('link', { name: '내 위키', exact: true })
    .click()
  await expect(page.getByRole('searchbox', { name: '위키 검색' })).toHaveValue('React')
  await page.screenshot({ path: '/tmp/wiki-index-independent-desktop.png' })
})

test('shared header keeps navigation visible across chat, full graph and wiki; restores the active conversation', async ({
  page,
}) => {
  await page.goto(`${BASE}/chat/${sessions[0]}`)
  await page
    .getByRole('textbox', { name: '질문', exact: true })
    .fill('헤더 이동 후에도 남아 있는 초안')
  const menu = page.getByRole('navigation', { name: '주요 메뉴' })
  await expect(menu.getByRole('link', { name: '대화', exact: true })).toHaveAttribute(
    'aria-current',
    'page'
  )
  await menu.getByRole('link', { name: '전체 그래프', exact: true }).click()
  await expect(page.getByRole('complementary', { name: '대화 목록' })).toHaveCount(0)
  await expect(menu.getByRole('link', { name: '전체 그래프', exact: true })).toHaveAttribute(
    'aria-current',
    'page'
  )
  await menu.getByRole('link', { name: '내 위키', exact: true }).click()
  await expect(page.getByRole('complementary', { name: '대화 목록' })).toHaveCount(0)
  await expect(menu.getByRole('link', { name: '내 위키', exact: true })).toHaveAttribute(
    'aria-current',
    'page'
  )
  await page.screenshot({ path: '/tmp/shared-header-wiki-desktop.png' })
  await menu.getByRole('link', { name: '대화', exact: true }).click()
  await expect(page).toHaveURL(`${BASE}/chat/${sessions[0]}`)
  await expect(page.getByRole('textbox', { name: '질문', exact: true })).toHaveValue(
    '헤더 이동 후에도 남아 있는 초안'
  )
  await page.setViewportSize({ width: 390, height: 844 })
  for (const label of ['대화', '전체 그래프', '내 위키'])
    await expect(menu.getByRole('link', { name: label, exact: true })).toBeVisible()
  await menu.getByRole('link', { name: '전체 그래프', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(`${BASE}/graph`)
  await page.screenshot({ path: '/tmp/shared-header-graph-mobile.png' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('sidebar rail, pointer and keyboard resize; graph search overlay and visible wiki source selector', async ({
  page,
}) => {
  await page.goto(`${BASE}/chat/${sessions[0]}`)
  const sidebar = page.getByRole('complementary', { name: '대화 목록' })
  const toggle = page.getByRole('button', { name: '대화 목록 펼치기 또는 접기' })
  const resize = page.getByRole('separator', { name: '대화 목록 너비 조절' })
  await expect(resize).toHaveAttribute('aria-valuenow', '288')
  await resize.focus()
  await page.keyboard.press('ArrowRight')
  await expect(resize).toHaveAttribute('aria-valuenow', '304')
  const bounds = await resize.boundingBox()
  if (!bounds) throw new Error('Resize handle missing')
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + 120)
  await page.mouse.down()
  await page.mouse.move(bounds.x + 64, bounds.y + 120)
  await page.mouse.up()
  const chatWidth = await resize.getAttribute('aria-valuenow')
  expect(Number(chatWidth)).toBeGreaterThan(340)
  const openToggle = await toggle.boundingBox()
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect((await sidebar.boundingBox())?.width).toBe(56)
  const closedToggle = await toggle.boundingBox()
  expect(closedToggle!.x + closedToggle!.width / 2).toBe(28)
  expect(closedToggle!.y + closedToggle!.height / 2).toBe(openToggle!.y + openToggle!.height / 2)
  expect((await page.getByRole('main').boundingBox())?.x).toBe(56)
  await page.screenshot({ path: '/tmp/sidebar-rail.png' })
  await toggle.click()
  await expect(resize).toBeVisible()
  await expect(page.getByRole('button', { name: '새 대화', exact: true })).toHaveCount(0)
  await expect(sidebar.getByRole('button', { name: '새 대화 시작', exact: true })).toBeVisible()
  const newChat = sidebar.getByRole('button', { name: '새 대화 시작', exact: true })
  await expect(newChat).toHaveAccessibleName('새 대화 시작')
  await expect(sidebar.getByRole('heading', { name: '최근 대화' })).toHaveCount(0)
  const newBounds = await newChat.boundingBox()
  const toggleBounds = await toggle.boundingBox()
  const logoBounds = await toggle.locator('..').boundingBox()
  expect(logoBounds!.width).toBe((await sidebar.boundingBox())!.width)
  expect(newBounds!.y).toBeGreaterThanOrEqual(toggleBounds!.y + toggleBounds!.height)
  expect(newBounds!.width).toBeGreaterThan((await sidebar.boundingBox())!.width - 30)
  await page.screenshot({ path: '/tmp/sidebar-expanded.png' })
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('link', { name: '전체 그래프' })
    .click()
  const search = page.getByRole('button', { name: /^개념 검색 열기/ })
  await expect(page.getByRole('searchbox', { name: '개념 검색' })).toHaveCount(0)
  await search.click()
  await expect(page.getByRole('searchbox', { name: '개념 검색' })).toBeFocused()
  await page.getByRole('searchbox', { name: '개념 검색' }).fill('React')
  await page.screenshot({ path: '/tmp/graph-search-dark.png' })
  await page.keyboard.press('Escape')
  await expect(search).toBeFocused()
  await expect(page.getByRole('searchbox', { name: '개념 검색' })).toHaveCount(0)
  await page.goto(`${BASE}/wiki/${concepts[0]}`)
  await expect(page.getByRole('button', { name: '위키 메뉴', exact: true })).toBeVisible()
  const wikiToggle = page.getByRole('button', { name: '위키 목록 펼치기 또는 접기' })
  const wikiList = page.getByRole('complementary', { name: '위키 탐색 목록' })
  const wikiResize = page.getByRole('separator', { name: '위키 목록 너비 조절' })
  await expect(wikiResize).toHaveAttribute('aria-valuenow', chatWidth!)
  await wikiResize.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(wikiResize).toHaveAttribute('aria-valuenow', String(Number(chatWidth) - 16))
  const wikiResizeBounds = await wikiResize.boundingBox()
  if (!wikiResizeBounds) throw new Error('Wiki resize handle missing')
  await page.mouse.move(wikiResizeBounds.x + 4, wikiResizeBounds.y + 100)
  await page.mouse.down()
  await page.mouse.move(wikiResizeBounds.x + 40, wikiResizeBounds.y + 100)
  await page.mouse.up()
  const wikiWidth = await wikiResize.getAttribute('aria-valuenow')
  expect(Number(wikiWidth)).toBeGreaterThan(Number(chatWidth) - 16)
  const wikiOpen = await wikiToggle.boundingBox()
  expect((await wikiToggle.locator('..').boundingBox())!.width).toBe(
    (await wikiList.boundingBox())!.width
  )
  await wikiToggle.click()
  await expect(wikiList).not.toBeVisible()
  const wikiClosed = await wikiToggle.boundingBox()
  expect(wikiClosed!.x + wikiClosed!.width / 2).toBe(28)
  expect(wikiClosed!.y + wikiClosed!.height / 2).toBe(wikiOpen!.y + wikiOpen!.height / 2)
  await page.screenshot({ path: '/tmp/wiki-sidebar-rail.png' })
  await wikiToggle.click()
  await expect(wikiList).toBeVisible()
  await expect(wikiResize).toHaveAttribute('aria-valuenow', wikiWidth!)
  await page.screenshot({ path: '/tmp/wiki-sidebar-expanded.png' })
  await page.reload()
  await expect(wikiResize).toHaveAttribute('aria-valuenow', wikiWidth!)
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('link', { name: '대화', exact: true })
    .click()
  await expect(resize).toHaveAttribute('aria-valuenow', wikiWidth!)
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('link', { name: '내 위키', exact: true })
    .click()
  await expect(wikiResize).toHaveAttribute('aria-valuenow', wikiWidth!)

  await expect(page.getByRole('combobox')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '위키 메뉴', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '내 위키', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '위키 목록으로 돌아가기' })).toHaveCount(0)
  await page.screenshot({ path: '/tmp/wiki-source-expanded.png' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${BASE}/chat/${sessions[0]}`)
  const mobileBack = page.getByRole('button', { name: '대화 목록 열기 또는 닫기', exact: true })
  await mobileBack.click()
  await expect(sidebar).toBeVisible()
  await expect(page.locator('#conversation')).not.toBeVisible()
  await page.screenshot({ path: '/tmp/sidebar-mobile.png' })
  await page.keyboard.press('Escape')
  await expect(mobileBack).toBeFocused()
  await expect(sidebar).not.toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('link', { name: '전체 그래프' })
    .click()
  await search.click()
  await page.screenshot({ path: '/tmp/graph-search-mobile.png' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('wiki library keeps reader during server search, paginates, restores list/read position and supports mobile', async ({
  page,
}) => {
  await prisma.wikiSection.updateMany({
    where: { wiki: { userId }, stableKey: 'intro' },
    data: {
      content: Array.from(
        { length: 80 },
        (_, i) => `본문 ${i}: 읽던 위치를 복원하는 긴 문서입니다.`
      ).join('\n\n'),
    },
  })
  for (let index = 0; index < 25; index++) {
    const c = await prisma.concept.create({
      data: { userId, canonicalName: `Library ${String(index).padStart(2, '0')}` },
    })
    await prisma.wiki.create({
      data: { userId, conceptId: c.id, createdAt: new Date(Date.UTC(2027, 0, index + 1)) },
    })
  }
  await page.goto(`${BASE}/wiki`)
  await expect(page.getByRole('heading', { name: '위키를 선택해 주세요' })).toBeVisible()
  const library = page.getByRole('complementary', { name: '위키 탐색 목록' })
  await expect(library.getByRole('button', { name: /^Library / })).toHaveCount(20)
  // The development overlay can cover the bottom-left button; exercise its keyboard action.
  await library.getByRole('button', { name: '위키 더 보기' }).focus()
  await page.keyboard.press('Enter')
  await expect(library.getByRole('button', { name: /^Library / })).toHaveCount(25)
  await library.getByRole('button', { name: /^React$/ }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('region', { name: '기본 문단', exact: true })).toBeVisible()
  const listScroll = library.getByLabel('위키 목록 스크롤')
  await listScroll.evaluate((element) => {
    element.scrollTop = 450
  })
  await expect.poll(() => listScroll.evaluate((element) => element.scrollTop)).toBe(450)
  const reader = page.getByLabel('위키 본문', { exact: true })
  await reader.evaluate((element) => {
    element.scrollTop = 600
  })
  await library.getByRole('searchbox', { name: '위키 검색' }).fill('Library 24')
  await library.getByRole('button', { name: '검색', exact: true }).click()
  await expect(library.getByRole('button', { name: /^Library / })).toHaveCount(1)
  await expect(page.getByRole('region', { name: '기본 문단', exact: true })).toBeVisible()
  await expect.poll(() => reader.evaluate((element) => element.scrollTop)).toBe(600)
  await library.getByRole('searchbox', { name: '위키 검색' }).fill('')
  await library.getByRole('button', { name: '검색', exact: true }).click()
  await expect.poll(() => listScroll.evaluate((element) => element.scrollTop)).toBe(450)
  await page.screenshot({ path: '/tmp/wiki-library-desktop.png' })
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('link', { name: '전체 그래프' })
    .click()
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('link', { name: '내 위키', exact: true })
    .click()
  await expect(page).toHaveURL(new RegExp(`/wiki/${concepts[0]}`))
  await expect.poll(() => reader.evaluate((element) => element.scrollTop)).toBe(600)
  await page.reload()
  await expect.poll(() => reader.evaluate((element) => element.scrollTop)).toBe(600)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(library).not.toBeVisible()
  await page.getByRole('button', { name: '위키 목록 열기 또는 닫기', exact: true }).click()
  await expect(library).toBeVisible()
  await page.screenshot({ path: '/tmp/wiki-library-mobile-list.png' })
  await expect(page.getByRole('button', { name: '위키 목록 닫기' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(reader).toBeVisible()
  const listToggle = await page
    .getByRole('button', { name: '위키 목록 열기 또는 닫기', exact: true })
    .boundingBox()
  const wikiTitle = await page
    .getByRole('heading', { name: 'React', exact: true })
    .locator('..')
    .boundingBox()
  if (!listToggle || !wikiTitle) throw new Error('Wiki title controls missing')
  expect(listToggle.y + listToggle.height).toBeLessThanOrEqual(wikiTitle.y)
  await expect(page.getByRole('button', { name: /돌아가기/ })).toHaveCount(0)
  await page.screenshot({ path: '/tmp/wiki-library-mobile-reader.png' })
  await expect(reader).toBeFocused()
  await page.getByRole('button', { name: '위키 목록 열기 또는 닫기', exact: true }).click()
  await expect(library.getByRole('heading', { name: '내 위키', exact: true })).toBeFocused()
  await library.getByRole('searchbox', { name: '위키 검색' }).fill('React')
  await library.getByRole('searchbox', { name: '위키 검색' }).press('Enter')
  await expect(library.getByRole('searchbox', { name: '위키 검색' })).toBeFocused()
  await library.getByRole('button', { name: /^React$/ }).focus()
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: '위키 메뉴', exact: true }).click()
  await page.getByRole('menuitem', { name: '지식 삭제', exact: true }).click()
  await page.getByRole('checkbox', { name: '모든 세션에 적용되는 것을 확인했어요.' }).check()
  await page.getByRole('button', { name: '모든 세션에서 삭제', exact: true }).click()
  await expect(page).toHaveURL(`${BASE}/wiki?q=React`)
  await page.reload()
  await expect(page).toHaveURL(`${BASE}/wiki?q=React`)
  expect(await prisma.concept.count({ where: { id: concepts[0], userId } })).toBe(0)
  expect(await prisma.wiki.count({ where: { conceptId: concepts[0], userId } })).toBe(0)

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('wiki actions keep reading clean; keyboard menu, source dialog, explicit update and confirmed delete', async ({
  page,
}) => {
  let generationRequests = 0
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/generations')) generationRequests++
  })
  await page.goto(`${BASE}/wiki/${concepts[0]}`)
  const trigger = page.getByRole('button', { name: '위키 메뉴', exact: true })
  await expect(trigger).toBeVisible()
  await expect(page.getByRole('combobox')).toHaveCount(0)
  await expect(page.getByText('다른 출처로 읽기 · 내용 보완', { exact: true })).toHaveCount(0)
  await expect(page.getByText('선택한 출처:', { exact: false })).toHaveCount(0)
  await page.screenshot({ path: '/tmp/wiki-clean-reader.png' })
  await trigger.focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('menuitem', { name: '다른 대화 기준으로 읽기' })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('menuitem', { name: '대화로 내용 보완하기' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await expect(page.getByRole('menu')).toHaveCount(0)
  await trigger.click()
  await page.screenshot({ path: '/tmp/wiki-actions-menu.png' })
  await page.getByRole('heading', { name: 'React', exact: true }).click()
  await expect(page.getByRole('menu')).toHaveCount(0)
  await trigger.click()
  await page.getByRole('menuitem', { name: '대화로 내용 보완하기' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: '취소', exact: true }).click()
  expect(generationRequests).toBe(0)
  await expect(trigger).toBeFocused()
  await trigger.click()
  await page.getByRole('menuitem', { name: '다른 대화 기준으로 읽기' }).click()
  await expect(page.getByRole('combobox', { name: '출처 대화', exact: true })).toHaveCount(0)
  await page.getByRole('radio', { name: '선택할 출처 대화', exact: true }).check()
  await page.screenshot({ path: '/tmp/wiki-source-choices.png' })
  await expect(page).not.toHaveURL(/sessionId=/)
  await page.getByRole('button', { name: '관련 문단 보기' }).click()
  await expect(page.getByRole('region', { name: '선택 출처 문단', exact: true })).toBeFocused()
  expect(generationRequests).toBe(0)
  await trigger.click()
  await page.getByRole('menuitem', { name: '다른 대화 기준으로 읽기' }).click()
  await page.getByRole('button', { name: '관련 문단 보기' }).click()
  await expect(page.getByRole('region', { name: '선택 출처 문단', exact: true })).toBeFocused()
  await page.setViewportSize({ width: 390, height: 844 })
  await trigger.click()
  await page.getByRole('menuitem', { name: '대화로 내용 보완하기' }).click()
  await page.getByRole('combobox', { name: '출처 대화', exact: true }).click()
  await page.screenshot({ path: '/tmp/wiki-action-dialog-mobile.png' })
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await expect(trigger).toBeFocused()
  await trigger.click()
  await page.getByRole('menuitem', { name: '지식 삭제', exact: true }).click()
  await page.getByRole('button', { name: '취소', exact: true }).click()
  expect(await prisma.wiki.count({ where: { conceptId: concepts[0], userId } })).toBe(1)
  await trigger.click()
  await page.getByRole('menuitem', { name: '지식 삭제', exact: true }).click()
  await page.getByRole('checkbox', { name: '모든 세션에 적용되는 것을 확인했어요.' }).check()
  await page.getByRole('button', { name: '모든 세션에서 삭제', exact: true }).click()
  await expect(page).toHaveURL(`${BASE}/wiki`)
  expect(await prisma.wiki.count({ where: { conceptId: concepts[0], userId } })).toBe(0)
  expect(await prisma.concept.count({ where: { id: concepts[0], userId } })).toBe(0)
  expect(await prisma.conceptRelation.count({ where: { userId } })).toBe(0)
})

test('expanded concept node: toggle, explicit reading, return, keyboard and mobile', async ({
  page,
}) => {
  await page.goto(`${BASE}/graph`)
  await node(page, 0).click()
  const popup = page.getByRole('region', { name: 'React 개념', exact: true })
  await expect(popup).toBeVisible()
  await expect(page).toHaveURL(/\/graph$/)
  await expect(node(page, 0).locator('[data-concept-card]')).toHaveCount(1)
  await page.screenshot({ path: '/tmp/graphgrep-global-popover-desktop.png' })
  await page.keyboard.press('Escape')
  await expect(popup).toHaveCount(0)
  await expect(node(page, 0)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(popup).toBeVisible()
  await popup.getByRole('button', { name: '위키 읽기', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/wiki/${concepts[0]}`))
  await page.goBack()
  await expect(popup).toBeVisible()
  await node(page, 0).click()
  await expect(popup).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: '화면 맞춤' }).click()
  await node(page, 0).click()
  await expect(popup).toBeVisible()
  const bounds = await popup.boundingBox()
  expect(bounds!.x).toBeGreaterThanOrEqual(0)
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390)
  await page.screenshot({ path: '/tmp/graphgrep-global-popover-mobile.png' })
  await page.keyboard.press('Escape')
  await node(page, 1).click()
  const missing = page.getByRole('region', { name: '새 개념 개념', exact: true })
  await expect(missing.getByRole('combobox', { name: '정리할 대화' })).toBeVisible()
  await expect(missing.getByRole('button', { name: '위키 생성 재시도' })).toBeDisabled()
  await missing.getByRole('combobox').selectOption(sessions[1])
  await expect(missing.getByRole('button', { name: '위키 생성 재시도' })).toBeEnabled()
  await page.keyboard.press('Escape')
  await node(page, 2).click()
  const orphan = page.getByRole('region', { name: '출처 없는 개념 개념', exact: true })
  await expect(orphan).toContainText('연결된 대화가 없어')
  await expect(orphan.getByRole('button', { name: '위키 생성 재시도' })).toBeDisabled()
})
