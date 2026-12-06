import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db'

const BASE = process.env.WIKI_TEST_URL ?? 'http://localhost:3159'
test.use({ channel: 'chrome', viewport: { width: 1440, height: 1000 } })
test.setTimeout(90000)
let userId = ''
let conceptId = ''
let firstSession = ''
let secondSession = ''
test.beforeEach(async ({ context }) => {
  const user = await prisma.user.create({
    data: { email: `wiki-live-${randomUUID()}@example.invalid`, name: '실제 위키 검증' },
  })
  userId = user.id
  const token = randomUUID()
  await prisma.session.create({
    data: { userId, sessionToken: token, expires: new Date(Date.now() + 3600000) },
  })
  await context.addCookies([
    { name: 'authjs.session-token', value: token, url: BASE, httpOnly: true, sameSite: 'Lax' },
  ])
  const first = await prisma.learningSession.create({
    data: {
      userId,
      title: '상태 대화',
      messages: { create: { role: 'assistant', content: '상태의 원본 대화입니다.' } },
    },
    include: { messages: true },
  })
  const second = await prisma.learningSession.create({
    data: {
      userId,
      title: '렌더링 대화',
      messages: { create: { role: 'assistant', content: '렌더링의 원본 대화입니다.' } },
    },
    include: { messages: true },
  })
  firstSession = first.id
  secondSession = second.id
  const concept = await prisma.concept.create({
    data: {
      userId,
      canonicalName: '실제 React 위키',
      description: '실제 API로 읽는 개념',
      sessionConcepts: { create: [{ sessionId: first.id }, { sessionId: second.id }] },
    },
  })
  conceptId = concept.id
  await prisma.wiki.create({
    data: {
      userId,
      conceptId,
      sources: { create: [{ sessionId: first.id }, { sessionId: second.id }] },
      sections: {
        create: [
          {
            stableKey: 'state',
            heading: '상태 설명',
            content: '실제 DB에 저장한 상태 설명입니다.',
            order: 0,
            sources: { create: { sessionId: first.id, messageId: first.messages[0].id } },
          },
          {
            stableKey: 'render',
            heading: '렌더링 설명',
            content: '실제 DB에 저장한 렌더링 설명입니다.',
            order: 1,
            sources: { create: { sessionId: second.id, messageId: second.messages[0].id } },
          },
        ],
      },
    },
  })
})
test.afterEach(async () => {
  if (userId) await prisma.user.delete({ where: { id: userId } })
})

/** No request interception. Uses real Auth.js, Prisma, graph, wiki read/search/delete APIs. AI is not invoked. */
test('real API session targets, sources, orphan wiki read, search and deletion', async ({
  page,
}) => {
  await page.goto(`${BASE}/chat/${firstSession}`)
  await page.locator(`[data-testid="rf__node-${conceptId}"]`).click()
  await expect(page.getByRole('region', { name: '상태 설명' })).toBeFocused()
  await page.goto(`${BASE}/chat/${secondSession}`)
  await page.locator(`[data-testid="rf__node-${conceptId}"]`).click()
  await expect(page.getByRole('region', { name: '렌더링 설명' })).toBeFocused()
  await page.getByRole('button', { name: '원본 대화 보기', exact: true }).click()
  const sourcePanel = page.getByRole('region', { name: '원본 대화 선택' })
  await expect(sourcePanel.getByRole('button')).toHaveCount(2)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: '원본 대화 보기', exact: true })).toBeFocused()
  await page.getByRole('button', { name: '원본 대화 보기', exact: true }).click()
  await page.screenshot({ path: '/tmp/wiki-source-popover.png' })
  await sourcePanel.getByRole('button', { name: '렌더링 대화', exact: true }).click()
  await expect(
    page.getByRole('region', { name: '원본 대화 확인' }).getByText('렌더링의 원본 대화입니다.')
  ).toBeVisible()
  await page.getByRole('button', { name: '원본 대화 닫기' }).click()
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('link', { name: '내 위키', exact: true })
    .click()
  await prisma.learningSession.deleteMany({
    where: { userId, id: { in: [firstSession, secondSession] } },
  })
  await page.getByRole('searchbox', { name: '위키 검색' }).fill('실제 React')
  await page.getByRole('button', { name: '검색', exact: true }).click()
  await page.getByRole('button', { name: /^실제 React 위키$/ }).click()
  await expect(page.getByRole('heading', { name: '실제 React 위키', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '원본 대화:', exact: false })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '원본 대화 없음', exact: true })).toBeDisabled()
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('link', { name: '내 위키', exact: true })
    .click()
  await page.getByRole('button', { name: '위키 메뉴', exact: true }).click()
  await page.getByRole('menuitem', { name: '위키 삭제', exact: true }).click()
  await page.getByRole('button', { name: '위키 삭제', exact: true }).click()
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await expect(page.getByRole('button', { name: /^실제 React 위키$/ })).toHaveCount(0)
  expect(await prisma.wiki.findFirst({ where: { conceptId, userId } })).toBeNull()
  expect(await prisma.concept.findFirst({ where: { id: conceptId, userId } })).not.toBeNull()
})
