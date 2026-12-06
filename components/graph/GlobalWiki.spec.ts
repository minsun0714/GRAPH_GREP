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
      data: { userId, canonicalName, description: `${canonicalName}의 설명` },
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
const detail = (page: Page) => page.getByRole('region', { name: '선택한 개념', exact: true })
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
  await expect(page.getByRole('region', { name: '기본 문단', exact: true })).toBeFocused()
  expect(requests.at(-1)?.searchParams.has('sessionId')).toBe(false)
  await expect(page).toHaveURL(new RegExp(`/wiki/${concepts[0]}`))
  await expect(node(page, 0)).toHaveCount(0)
  await page.goBack()
  await expect(node(page, 0)).toBeVisible()
  await expect(viewport).toHaveAttribute('style', transform ?? '')
  await detail(page)
    .getByRole('listitem')
    .filter({ hasText: '선택할 출처 대화' })
    .getByRole('button', { name: '이 출처의 위키 읽기' })
    .click()
  await expect(page.getByRole('region', { name: '선택 출처 문단', exact: true })).toBeFocused()
  expect(requests.at(-1)?.searchParams.get('sessionId')).toBe(sessions[1])
  await page.screenshot({ path: '/tmp/global-wiki-desktop.png' })
  await page.getByRole('button', { name: '전체 그래프로 돌아가기', exact: true }).click()
  // Selecting a wiki-less node retains source exploration.
  await node(page, 1).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('region', { name: '위키 읽기' })).toBeHidden()
  await expect(detail(page).getByText('새 개념의 설명', { exact: true })).toBeVisible()
  await node(page, 0).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('region', { name: '기본 문단', exact: true })).toBeFocused()
  await page.getByRole('button', { name: '전체 그래프로 돌아가기', exact: true }).click()
  await expect(viewport).toHaveAttribute('style', transform ?? '')
  await page.getByRole('searchbox', { name: '개념 검색' }).fill('React')
  await expect(page.getByText('1개 개념 · 0개 관계', { exact: true })).toBeVisible()
  await expect(viewport).toHaveAttribute('style', transform ?? '')
  await page.getByRole('button', { name: '새로고침', exact: true }).click()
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
  await expect(detail(page).getByRole('link', { name: '선택할 출처 대화' })).toHaveAttribute(
    'href',
    `/chat/${sessions[1]}`
  )
  expect(attempt).toBe(0)
  await detail(page).getByRole('button', { name: '이 출처로 위키 만들기' }).click()
  await page.getByRole('button', { name: '위키 만들기', exact: true }).click()
  await expect(page.getByRole('region', { name: '생성된 문단', exact: true })).toBeFocused()
  await page.getByRole('button', { name: '전체 그래프로 돌아가기', exact: true }).click()
  await expect(detail(page).getByRole('button', { name: '이 출처의 위키 읽기' })).toBeVisible()
  await detail(page).getByRole('button', { name: '이 출처의 위키 읽기' }).click()
  const created = await snapshot(page)
  expect(created.revision).not.toBe(before.revision)
  expect(created.nodes.find((item) => item.id === concepts[1])?.wikiTarget?.sectionKey).toBe(
    'created'
  )
  await page.getByRole('button', { name: '선택한 대화로 보완하기' }).click()
  await expect(page.getByRole('region', { name: '보완된 기본 문단', exact: true })).toBeFocused()
  const updated = await snapshot(page)
  expect(updated.revision).not.toBe(created.revision)
  expect(updated.nodes.find((item) => item.id === concepts[1])?.wikiTarget?.sectionKey).toBe(
    'updated'
  )
  await page
    .getByRole('navigation', { name: '위키 탐색' })
    .getByRole('button', { name: '내 위키', exact: true })
    .click()
  await page.getByRole('button', { name: '새 개념 위키 삭제' }).click()
  await page.getByRole('button', { name: '위키 삭제', exact: true }).click()
  await page.getByRole('link', { name: '전체 그래프', exact: true }).click()
  await expect(detail(page).getByRole('button', { name: '이 출처로 위키 만들기' })).toBeVisible()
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
  await page.getByRole('button', { name: '새로고침', exact: true }).click()
  await expect(page.getByText('3개 개념 · 1개 관계', { exact: true })).toBeVisible()
  await node(page, 0).click()
  await expect(page.getByRole('region', { name: '기본 문단', exact: true })).toBeFocused()
  await expect(
    page.getByRole('region', { name: '위키 읽기' }).getByText('출처 없음', { exact: false }).first()
  ).toBeVisible()
  await page.getByRole('button', { name: '전체 그래프로 돌아가기', exact: true }).click()
  await expect(detail(page)).toContainText('남아 있는 출처 대화가 없어요')
  expect((await page.request.delete(`${BASE}/api/concepts/${concepts[0]}`)).status()).toBe(204)
  await page.getByRole('button', { name: '새로고침', exact: true }).click()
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
  await expect(page.getByRole('region', { name: '기본 문단', exact: true })).toBeFocused()
  await expect(page.getByRole('region', { name: '기본 문단', exact: true })).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: '/tmp/global-wiki-mobile.png' })
  await page.getByRole('button', { name: '전체 그래프로 돌아가기', exact: true }).click()
  await detail(page)
    .getByRole('listitem')
    .filter({ hasText: '선택할 출처 대화' })
    .getByRole('button', { name: '이 출처의 위키 읽기' })
    .click()
  await expect(page.getByRole('region', { name: '선택 출처 문단', exact: true })).toBeFocused()
  await page.getByRole('button', { name: '전체 그래프로 돌아가기', exact: true }).click()
  await expect(page.getByRole('complementary', { name: '대화 목록' })).toHaveCount(0)
  await page.getByRole('link', { name: '내 위키', exact: true }).click()
  await expect(page.getByRole('heading', { name: '내 위키', exact: true, level: 2 })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('searchbox', { name: '개념 검색' })).toBeVisible()
})

test('standalone wiki URLs survive refresh; context selection is explicit; history and login recovery keep the destination', async ({
  page,
}) => {
  await page.goto(`${BASE}/wiki/${concepts[0]}`)
  await expect(page.getByRole('region', { name: '기본 문단', exact: true })).toBeFocused()
  await expect(page.getByRole('link', { name: '내 위키', exact: true })).toHaveAttribute(
    'aria-current',
    'page'
  )
  await expect(page.locator('.react-flow')).toHaveCount(0)
  await page.getByText('다른 출처로 읽기 · 내용 보완', { exact: true }).click()
  await page.getByLabel('문단을 찾거나 보완할 대화').selectOption(sessions[1])
  await expect(page).toHaveURL(new RegExp(`sessionId=${sessions[1]}`))
  await expect(page.getByRole('region', { name: '선택 출처 문단', exact: true })).toBeFocused()
  await page.reload()
  await expect(page.getByRole('region', { name: '선택 출처 문단', exact: true })).toBeFocused()
  await page
    .getByRole('region', { name: '선택 출처 문단', exact: true })
    .getByRole('button', { name: '원본 대화: 선택할 출처 대화' })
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
  await page.getByRole('button', { name: '내 위키', exact: true }).click()
  await page.getByRole('searchbox', { name: '위키 검색' }).fill('React')
  await page.getByRole('button', { name: '검색', exact: true }).click()
  await expect(page).toHaveURL(/\/wiki\?q=React$/)
  await page.reload()
  await expect(page.getByRole('searchbox', { name: '위키 검색' })).toHaveValue('React')
  await page.getByRole('button', { name: /^React .*정리$/ }).click()
  await page.getByRole('button', { name: '위키 목록으로 돌아가기', exact: true }).click()
  await expect(page.getByRole('searchbox', { name: '위키 검색' })).toHaveValue('React')
  await page.screenshot({ path: '/tmp/wiki-index-independent-desktop.png' })
})
