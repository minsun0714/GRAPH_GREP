import { test, expect, type Page } from '@playwright/test'
import { loadEnvConfig } from '@next/env'
import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db'
import type { Generation, Message, Session } from '@/types/api'

loadEnvConfig(process.cwd())
test.use({ channel: 'chrome' })
const BASE_URL = process.env.CHAT_TEST_URL ?? 'http://localhost:3103'
let userId: string

test.beforeEach(async ({ context }) => {
  // The Next dev indicator overlays the mobile tab bar; it is not product UI.
  await context.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style')
      style.textContent = 'nextjs-portal { display: none !important; }'
      document.head.append(style)
    })
  })

  const user = await prisma.user.create({
    data: { email: `chat-ui-${randomUUID()}@example.invalid`, name: '채팅 테스트' },
  })
  userId = user.id
  const token = randomUUID()
  await prisma.session.create({
    data: { userId, sessionToken: token, expires: new Date(Date.now() + 3600000) },
  })
  await context.addCookies([
    { name: 'authjs.session-token', value: token, url: BASE_URL, httpOnly: true, sameSite: 'Lax' },
  ])
})
test.afterEach(async () => {
  if (userId) await prisma.user.delete({ where: { id: userId } })
})

/** Browser-only contract fixtures. Auth remains real; these are NOT real chat/API verification. */
async function mockChatApi(page: Page) {
  const now = '2026-12-05T10:00:00.000Z'
  const sessions: Session[] = Array.from({ length: 23 }, (_, i) => ({
    id: `seed-${i}`,
    title: `이전 대화 ${i + 1}`,
    createdAt: now,
    updatedAt: now,
    activeGenerationId: null,
    lastGenerationId: null,
  }))
  const messages = new Map<string, Message[]>(
    sessions.map((s) => [
      s.id,
      [
        {
          id: `${s.id}-u`,
          sessionId: s.id,
          role: 'user',
          content: `${s.title} 질문`,
          createdAt: now,
        },
      ],
    ])
  )
  const generations = new Map<string, Generation>()
  const replay = new Map<string, Generation>()
  const requests: { key: string; body: Record<string, string> }[] = []
  const finishAt = new Map<string, number>()
  const complete = (g: Generation) => {
    const session = sessions.find((s) => s.id === g.sessionId)!
    if (g.status !== 'streaming') return
    g.status = 'completed'
    g.assistantMessageId = `${g.id}-a`
    session.activeGenerationId = null
    if (session.title === '새 대화') session.title = '새 질문의 개념 정리'
    messages.get(session.id)!.push({
      id: g.assistantMessageId,
      sessionId: session.id,
      role: 'assistant',
      content: '테스트 답변: 개념을 차근차근 설명합니다.\n```ts\nconst learned = true\n```',
      createdAt: now,
    })
  }
  await page.route('**/api/draft', (route) =>
    route.fulfill({ status: 404, json: { error: '초안 없음' } })
  )
  await page.route('**/api/sessions**', async (route) => {
    const url = new URL(route.request().url()),
      method = route.request().method()
    const parts = url.pathname.split('/')
    const id = parts[3]
    if (!id) {
      const start = Number(url.searchParams.get('cursor') ?? 0)
      await route.fulfill({
        json: {
          data: sessions.slice(start, start + 20),
          page: { nextCursor: sessions.length > start + 20 ? String(start + 20) : null },
        },
      })
      return
    }
    const session = sessions.find((s) => s.id === id)
    if (!session) {
      await route.fulfill({ status: 404, json: { error: '없음' } })
      return
    }
    if (parts[4] === 'messages') {
      await route.fulfill({ json: { data: messages.get(id) ?? [], page: { nextCursor: null } } })
      return
    }
    if (method === 'PATCH')
      session.title = (route.request().postDataJSON() as { title: string }).title
    if (method === 'DELETE') {
      sessions.splice(sessions.indexOf(session), 1)
      await route.fulfill({ status: 204 })
      return
    }
    await route.fulfill({ json: { data: session } })
  })
  await page.route('**/api/generations/**', async (route) => {
    const parts = new URL(route.request().url()).pathname.split('/')
    const generation = generations.get(parts[3])!
    if (parts[4] === 'cancel') {
      generation.status = 'cancelled'
      sessions.find((s) => s.id === generation.sessionId)!.activeGenerationId = null
    } else if (Date.now() >= (finishAt.get(generation.id) ?? Infinity)) complete(generation)
    await route.fulfill({ json: { data: generation } })
  })
  await page.route('**/api/chat', async (route) => {
    const body = route.request().postDataJSON() as Record<string, string>
    const key = route.request().headers()['idempotency-key']
    requests.push({ key, body })
    const previous = replay.get(key)
    if (previous) {
      await route.fulfill({ json: { data: previous, replayed: true } })
      return
    }
    const id = body.sessionId ?? `new-${requests.length}`
    let session = sessions.find((s) => s.id === id)
    if (!session) {
      session = {
        id,
        title: '새 대화',
        createdAt: now,
        updatedAt: now,
        activeGenerationId: null,
        lastGenerationId: null,
      }
      sessions.unshift(session)
      messages.set(id, [])
    }
    const userMessageId = body.retryOfGenerationId
      ? generations.get(body.retryOfGenerationId)!.userMessageId
      : `u-${requests.length}`
    if (!body.retryOfGenerationId)
      messages.get(id)!.push({
        id: userMessageId,
        sessionId: id,
        role: 'user',
        content: body.userMessage ?? '초안 질문',
        createdAt: now,
      })
    const generation: Generation = {
      id: `g-${requests.length}`,
      sessionId: id,
      userMessageId,
      assistantMessageId: null,
      status: 'streaming',
      errorCode: null,
      createdAt: now,
      updatedAt: now,
    }
    generations.set(generation.id, generation)
    replay.set(key, generation)
    session.activeGenerationId = generation.id
    session.lastGenerationId = generation.id
    const accepted = `event: accepted\ndata: ${JSON.stringify({ sessionId: id, generationId: generation.id, userMessageId })}\n\n`
    if (body.userMessage === '실패 질문') {
      generation.status = 'failed'
      session.activeGenerationId = null
      await route.fulfill({
        contentType: 'text/event-stream',
        body:
          accepted +
          `event: failed\ndata: ${JSON.stringify({ generationId: generation.id, code: 'AI_UNAVAILABLE', message: '테스트 실패' })}\n\n`,
      })
      return
    }
    if (body.userMessage !== '중단 질문') finishAt.set(generation.id, Date.now() + 1500)
    if (body.userMessage === '접수 유실') {
      await route.abort('connectionreset')
      return
    }
    // Deliberate EOF without terminal: the UI must recover via generation polling.
    await route.fulfill({
      contentType: 'text/event-stream',
      body:
        accepted +
        `event: delta\ndata: ${JSON.stringify({ generationId: generation.id, seq: 1, text: '작성 중인 답변' })}\n\n`,
    })
  })
  return { requests, sessions, messages, generations }
}

test('[mock contract] 새 질문 → 다른 세션 → 복귀 → 새로고침 → 이어서 질문', async ({ page }) => {
  const fixture = await mockChatApi(page)
  await page.goto(`${BASE_URL}/chat`)
  await expect(page.getByRole('heading', { name: '어떤 개념이 궁금한가요?' })).toBeVisible()
  await page.getByRole('textbox', { name: '질문', exact: true }).fill('첫 질문')
  await page.getByRole('button', { name: '전송', exact: true }).click()
  await expect(page).toHaveURL(/\/chat\/new-1$/)
  await expect(page.getByRole('article', { name: '내 질문', exact: true })).toContainText('첫 질문')
  await page.getByRole('link', { name: '이전 대화 1', exact: true }).press('Enter')
  await expect(page.getByRole('article', { name: '내 질문', exact: true })).toContainText(
    '이전 대화 1 질문'
  )
  await page.goBack()
  await expect(page).toHaveURL(/\/chat\/new-1$/)
  await expect(page.getByRole('article', { name: 'AI 답변', exact: true })).toContainText(
    '테스트 답변',
    { timeout: 10000 }
  )
  await page.reload()
  await expect(page.getByRole('article', { name: 'AI 답변', exact: true })).toContainText(
    '테스트 답변'
  )
  await expect(
    page.getByRole('link', { name: '새 질문의 개념 정리', exact: true })
  ).toHaveAttribute('aria-current', 'page')
  await page.getByRole('textbox', { name: '질문', exact: true }).fill('이어서 질문')
  await page.getByRole('button', { name: '전송', exact: true }).click()
  await expect.poll(() => fixture.requests.length).toBe(2)
  expect(fixture.requests[1].body.sessionId).toBe('new-1')
  expect(fixture.requests[0].key).toMatch(/^[0-9a-f-]{36}$/)
})

test('[mock contract] 실패 후 새로고침과 명시적 재시도는 질문을 재사용', async ({ page }) => {
  const fixture = await mockChatApi(page)
  await page.goto(`${BASE_URL}/chat`)
  await page.getByRole('textbox', { name: '질문', exact: true }).fill('실패 질문')
  await page.getByRole('button', { name: '전송', exact: true }).click()
  await expect(page.getByRole('button', { name: '답변 다시 시도' })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: '답변 다시 시도' }).click()
  await expect(page.getByRole('article', { name: 'AI 답변', exact: true })).toContainText(
    '테스트 답변',
    { timeout: 10000 }
  )
  expect(fixture.requests[1].body).toEqual({ sessionId: 'new-1', retryOfGenerationId: 'g-1' })
  expect(fixture.messages.get('new-1')!.filter((m) => m.role === 'user')).toHaveLength(1)
})

test('[mock contract] 중단은 cancel API로 확정하고 부분 답변을 지운다', async ({ page }) => {
  await mockChatApi(page)
  await page.goto(`${BASE_URL}/chat`)
  await page.getByRole('textbox', { name: '질문', exact: true }).fill('중단 질문')
  await page.getByRole('button', { name: '전송', exact: true }).click()
  await expect(page).toHaveURL(/\/chat\/new-1$/)
  await expect(page.getByRole('main')).toContainText('작성 중인 답변')
  await expect(page.getByRole('textbox', { name: '질문', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: '중단', exact: true }).click()
  await expect(
    page.getByRole('main').getByText('답변 생성을 중단했어요.', { exact: false })
  ).toBeVisible()
  await expect(page.getByText('작성 중인 답변', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: '질문', exact: true })).toBeEnabled()
})

test('[mock contract] accepted 유실 시 새로고침해도 같은 멱등성 키로 복구', async ({ page }) => {
  const fixture = await mockChatApi(page)
  await page.goto(`${BASE_URL}/chat`)
  await page.getByRole('textbox', { name: '질문', exact: true }).fill('접수 유실')
  await page.getByRole('button', { name: '전송', exact: true }).click()
  await expect(page.getByRole('button', { name: '접수 상태 확인' })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: '접수 상태 확인' }).click()
  await expect(page).toHaveURL(/\/chat\/new-1$/)
  await expect(page.getByRole('article', { name: 'AI 답변', exact: true })).toContainText(
    '테스트 답변',
    { timeout: 10000 }
  )
  expect(fixture.requests[0].key).toBe(fixture.requests[1].key)
  expect(fixture.messages.get('new-1')!.filter((m) => m.role === 'user')).toHaveLength(1)
})

test('[mock contract] 목록 추가 로딩, 제목 변경, 삭제 취소와 확정', async ({ page }) => {
  await mockChatApi(page)
  await page.goto(`${BASE_URL}/chat`)
  await page.getByRole('button', { name: '대화 더 보기' }).click()
  await expect(page.getByRole('link', { name: '이전 대화 23', exact: true })).toBeVisible()
  await page.getByRole('link', { name: '이전 대화 1', exact: true }).press('Enter')
  const menuTrigger = page.getByRole('button', { name: '이전 대화 1 메뉴', exact: true })
  await menuTrigger.focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('menuitem', { name: '제목 변경', exact: true })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('menuitem', { name: '삭제', exact: true })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menuTrigger).toBeFocused()
  await menuTrigger.click()
  await expect(page.getByRole('menu')).toBeVisible()
  await menuTrigger.click()
  await expect(page.getByRole('menu')).not.toBeVisible()
  await menuTrigger.click()
  await page.screenshot({ path: '/tmp/session-menu-desktop.png' })
  await page.getByRole('menuitem', { name: '제목 변경', exact: true }).click()
  await page.getByRole('textbox', { name: '제목', exact: true }).fill('내가 바꾼 제목')
  await page.getByRole('button', { name: '확인', exact: true }).click()
  await expect(page.getByRole('heading', { name: '내가 바꾼 제목', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '내가 바꾼 제목 메뉴', exact: true }).click()
  await page.getByRole('menuitem', { name: '삭제', exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await page.getByRole('button', { name: '내가 바꾼 제목 메뉴', exact: true }).click()
  await page.getByRole('menuitem', { name: '삭제', exact: true }).click()
  await page.getByRole('button', { name: '확인', exact: true }).click()
  await expect(page).toHaveURL(`${BASE_URL}/chat`)
  await expect(page.getByRole('link', { name: '내가 바꾼 제목', exact: true })).toHaveCount(0)
})

test('[mock contract] 모바일 목록 키보드 닫기와 가로 넘침 없음', async ({ page }) => {
  await mockChatApi(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${BASE_URL}/chat`)
  await page.getByRole('button', { name: '대화 목록 열기 또는 닫기' }).click()
  await expect(page.getByRole('navigation', { name: '최근 대화' })).toBeVisible()
  await expect(page.locator('#conversation')).not.toBeVisible()
  await expect(page.getByRole('navigation', { name: '주요 메뉴' })).toBeVisible()
  await page.screenshot({ path: '/tmp/mobile-chat-list.png' })
  const list = page.getByRole('navigation', { name: '최근 대화' })
  await list.evaluate((element) => {
    element.scrollTop = 120
  })
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '대화 목록 열기 또는 닫기', exact: true }).click()
  await expect.poll(() => list.evaluate((element) => element.scrollTop)).toBe(120)

  await page.getByRole('link', { name: '이전 대화 1', exact: true }).click()
  await expect(page.locator('#conversation')).toBeVisible()
  await page.getByRole('button', { name: '이전 대화 1 메뉴', exact: true }).click()
  await page.getByRole('menuitem', { name: '제목 변경' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  const longTitle = 'React 상태와 비동기 렌더링이 실제 사용자 인터페이스에 반영되는 과정 알아보기'
  await page.getByRole('textbox', { name: '제목', exact: true }).fill(longTitle)
  await page.getByRole('button', { name: '확인', exact: true }).click()
  await expect(page.getByRole('heading', { name: longTitle, exact: true })).toBeVisible()
  await page.getByRole('button', { name: '대화 목록 열기 또는 닫기', exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('navigation', { name: '최근 대화' })).not.toBeVisible()
  await expect(page.getByRole('button', { name: '대화 목록 열기 또는 닫기' })).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: '/tmp/graphgrep-chat-mobile.png', fullPage: true })
  const tabs = page.getByRole('navigation', { name: '주요 메뉴' })
  const tabBox = await tabs.boundingBox()
  expect(tabBox!.y).toBeGreaterThan(750)
  const input = page.getByRole('textbox', { name: '질문', exact: true })
  await input.fill('모바일 초안 유지')
  // Desktop automation cannot open a native keyboard; emulate its VisualViewport resize.
  await page.evaluate(() => {
    Object.defineProperty(window.visualViewport!, 'height', { configurable: true, value: 420 })
    window.visualViewport!.dispatchEvent(new Event('resize'))
  })
  await expect(tabs).not.toBeVisible()
  await expect(input).toHaveValue('모바일 초안 유지')
  await page.evaluate(() => {
    Reflect.deleteProperty(window.visualViewport!, 'height')
    window.visualViewport!.dispatchEvent(new Event('resize'))
  })
  await expect(tabs).toBeVisible()
  await page.setViewportSize({ width: 320, height: 700 })
  await expect(tabs).toBeVisible()
  const header = page.getByRole('banner')
  expect((await header.boundingBox())!.height).toBeLessThan(80)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: '/tmp/mobile-chat-320.png' })
})

for (const intent of ['restore', 'send'] as const) {
  test(`[mock contract] 로그인 초안 ${intent} 의도 분리`, async ({ page }) => {
    const fixture = await mockChatApi(page)
    await page.route('**/api/draft', (route) =>
      route.fulfill({
        json: {
          data: {
            id: 'draft-test',
            question: '초안 질문',
            intent,
            status: 'pending',
            expiresAt: '2030-01-01',
            delivery: null,
          },
        },
      })
    )
    await page.goto(`${BASE_URL}/chat?handoff=${intent}`)
    if (intent === 'restore') {
      await expect(page.getByRole('textbox', { name: '질문', exact: true })).toHaveValue(
        '초안 질문'
      )
      expect(fixture.requests).toHaveLength(0)
    } else {
      await expect(page).toHaveURL(/\/chat\/new-1$/)
      expect(fixture.requests[0].body).toEqual({ draftId: 'draft-test' })
      expect(fixture.requests).toHaveLength(1)
    }
  })
}

test('[real API + DB] 목록·이력·제목·삭제·URL 복원', async ({ page, context }) => {
  const create = await context.request.post(`${BASE_URL}/api/sessions`, {
    headers: { 'Idempotency-Key': randomUUID() },
    data: { title: '실제 API 대화' },
  })
  expect(create.status()).toBe(201)
  const { data: session } = (await create.json()) as { data: Session }
  await prisma.message.create({
    data: { sessionId: session.id, role: 'user', content: '실제 DB에 저장한 질문' },
  })
  await page.goto(`${BASE_URL}/chat/${session.id}`)
  await expect(page.getByRole('article', { name: '내 질문', exact: true })).toContainText(
    '실제 DB에 저장한 질문'
  )
  await page.getByRole('button', { name: '새 대화 시작', exact: true }).click()
  await page.getByRole('link', { name: '실제 API 대화', exact: true }).click()
  await page.reload()
  await expect(page.getByRole('article', { name: '내 질문', exact: true })).toContainText(
    '실제 DB에 저장한 질문'
  )
  await page.getByRole('button', { name: '실제 API 대화 메뉴', exact: true }).click()
  await page.getByRole('menuitem', { name: '제목 변경', exact: true }).click()
  await page.getByRole('textbox', { name: '제목', exact: true }).fill('수정된 실제 대화')
  await page.getByRole('button', { name: '확인', exact: true }).click()
  await expect(page.getByRole('heading', { name: '수정된 실제 대화', exact: true })).toBeVisible()
  await page.screenshot({ path: '/tmp/graphgrep-chat-desktop.png', fullPage: true })
  await page.getByRole('button', { name: '수정된 실제 대화 메뉴', exact: true }).click()
  await page.getByRole('menuitem', { name: '삭제', exact: true }).click()
  await page.getByRole('button', { name: '확인', exact: true }).click()
  await expect(page).toHaveURL(`${BASE_URL}/chat`)
  expect((await context.request.get(`${BASE_URL}/api/sessions/${session.id}`)).status()).toBe(404)
})

test('[real AI, opt-in] 새 대화 → 질문 → 다른 세션 → 복귀 → 새로고침', async ({
  page,
  context,
}) => {
  test.skip(
    process.env.RUN_LIVE_CHAT !== '1',
    'Requires a valid AI key and explicit paid live-test opt-in'
  )
  test.setTimeout(120000)
  await context.request.post(`${BASE_URL}/api/sessions`, {
    headers: { 'Idempotency-Key': randomUUID() },
    data: { title: '다른 실제 대화' },
  })
  await page.goto(`${BASE_URL}/chat`)
  await page
    .getByRole('textbox', { name: '질문', exact: true })
    .fill('HTTP가 무엇인지 두 문장으로 설명해 주세요.')
  await page.getByRole('button', { name: '전송', exact: true }).click()
  await expect(page).toHaveURL(/\/chat\/[^/?]+$/, { timeout: 30000 })
  const url = page.url()
  await expect(page.getByRole('article', { name: 'AI 답변', exact: true })).toBeVisible({
    timeout: 90000,
  })
  await expect(page.getByRole('textbox', { name: '질문', exact: true })).toBeEnabled({
    timeout: 90000,
  })
  const other = page.getByRole('link', { name: '다른 실제 대화', exact: true })
  const otherPath = await other.getAttribute('href')
  await other.click()
  await expect(page).toHaveURL(`${BASE_URL}${otherPath}`)
  await page.goBack()
  await expect(page).toHaveURL(url)
  await page.reload()
  await expect(page.getByRole('article', { name: 'AI 답변', exact: true })).toBeVisible()
})

test('[real API + DB] 이전 메시지 페이지 로딩 및 직접 접근 없는 세션', async ({ page }) => {
  const session = await prisma.learningSession.create({ data: { userId, title: '메시지 페이지' } })
  await prisma.message.createMany({
    data: Array.from({ length: 25 }, (_, index) => ({
      sessionId: session.id,
      role: 'user',
      content: `저장 질문 ${index + 1}`,
      createdAt: new Date(1700000000000 + index * 1000),
    })),
  })
  await page.goto(`${BASE_URL}/chat/${session.id}`)
  await expect(page.getByText('저장 질문 1', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: '이전 메시지 보기' }).click()
  await expect(page.getByText('저장 질문 1', { exact: true })).toBeVisible()
  await page.goto(`${BASE_URL}/chat/does-not-exist`)
  await expect(page.getByRole('heading', { name: '대화를 불러오지 못했어요' })).toBeVisible()
  await expect(page.getByRole('button', { name: '전송', exact: true })).toBeDisabled()
  await expect(page.getByText('저장 질문 1', { exact: true })).toHaveCount(0)
})

test('[real auth] 비로그인 직접 접근은 로그인으로 이동', async ({ page, context }) => {
  await context.clearCookies()
  await page.goto(`${BASE_URL}/chat`)
  await expect(page).toHaveURL(`${BASE_URL}/login?intent=restore&returnTo=%2Fchat`)
  await expect(page.getByRole('button', { name: 'Google로 계속하기' })).toBeVisible()
})

test('[real auth] 로그아웃 후 홈 이동·인증 해제·보호 경로 접근 차단', async ({ page, context }) => {
  await page.goto(`${BASE_URL}/chat`)
  await page.getByRole('textbox', { name: '질문', exact: true }).fill('로그아웃 시 정리할 질문')
  await page.getByRole('button', { name: '로그아웃', exact: true }).click()
  await expect(page).toHaveURL(`${BASE_URL}/`)
  expect((await context.request.get(`${BASE_URL}/api/me`)).status()).toBe(401)
  expect(
    await page.evaluate(() =>
      Object.keys(sessionStorage).filter((key) => key.startsWith('graphgrep:chat:'))
    )
  ).toHaveLength(0)
  await page.goto(`${BASE_URL}/chat`)
  await expect(page).toHaveURL(`${BASE_URL}/login?intent=restore&returnTo=%2Fchat`)
})

test('[mock contract] 이미 접수한 로그인 초안은 기존 대화로 복귀', async ({ page }) => {
  const fixture = await mockChatApi(page)
  const session = fixture.sessions[0]
  session.lastGenerationId = 'existing-generation'
  fixture.generations.set('existing-generation', {
    id: 'existing-generation',
    sessionId: session.id,
    userMessageId: `${session.id}-u`,
    assistantMessageId: 'existing-answer',
    status: 'completed',
    errorCode: null,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
  })
  fixture.messages.get(session.id)!.push({
    id: 'existing-answer',
    sessionId: session.id,
    role: 'assistant',
    content: '이미 저장된 초안 답변',
    createdAt: session.createdAt,
  })
  await page.route('**/api/draft', (route) =>
    route.fulfill({
      json: {
        data: {
          id: 'sent-draft',
          question: '이전 질문',
          intent: 'send',
          status: 'sent',
          expiresAt: '2030-01-01',
          delivery: {
            sessionId: session.id,
            userMessageId: `${session.id}-u`,
            generationId: 'existing-generation',
          },
        },
      },
    })
  )
  await page.goto(`${BASE_URL}/chat?handoff=send`)
  await expect(page).toHaveURL(`${BASE_URL}/chat/${session.id}`)
  await expect(page.getByRole('article', { name: 'AI 답변', exact: true })).toContainText(
    '이미 저장된 초안 답변'
  )
  expect(fixture.requests).toHaveLength(0)
})

test('[mock auth failure] 로그아웃 실패 시 현재 질문과 재시도 유지', async ({ page }) => {
  await page.goto(`${BASE_URL}/chat`)
  await page.getByRole('textbox', { name: '질문', exact: true }).fill('유지할 질문')
  await page.route('**/api/auth/signout', (route) => route.abort('failed'))
  await page.getByRole('button', { name: '로그아웃', exact: true }).click()
  await expect(
    page.getByText('로그아웃하지 못했어요. 연결을 확인하고 다시 시도해 주세요.', { exact: true })
  ).toBeVisible()
  await expect(page.getByRole('textbox', { name: '질문', exact: true })).toHaveValue('유지할 질문')
  await expect(page.getByRole('button', { name: '로그아웃', exact: true })).toBeEnabled()
})

test('[real DB] Markdown 답변 렌더링과 모바일 넘침 방지', async ({ page }) => {
  const session = await prisma.learningSession.create({ data: { userId, title: 'Markdown 확인' } })
  const markdown = [
    '# 개념 정리',
    '',
    '**중요한 내용**과 `inlineCode`',
    '',
    '- 첫 번째 항목',
    '- 두 번째 항목',
    '',
    '> 참고 문장',
    '',
    '| 개념 | 설명 |',
    '| --- | --- |',
    '| React | UI 라이브러리 |',
    '',
    '[공식 문서](https://react.dev)',
    '[위험 링크](javascript:alert(1))',
    '',
    '![외부 이미지](https://example.invalid/tracking.png)',
    '<script>alert(1)</script>',
    '',
    '```typescript',
    `const longLine = "${'x'.repeat(200)}";`,
  ].join('\n')
  await prisma.message.createMany({
    data: [
      { sessionId: session.id, role: 'user', content: '**질문 원문**' },
      { sessionId: session.id, role: 'assistant', content: markdown },
    ],
  })
  await page.goto(`${BASE_URL}/chat/${session.id}`)
  const answer = page.getByRole('article', { name: 'AI 답변' })
  await expect(answer.getByRole('heading', { name: '개념 정리' })).toBeVisible()
  await expect(answer.locator('strong')).toHaveText('중요한 내용')
  await expect(answer.getByRole('listitem')).toHaveCount(2)
  await expect(answer.getByRole('table')).toBeVisible()
  await expect(answer.getByRole('link', { name: '공식 문서' })).toHaveAttribute(
    'rel',
    'noopener noreferrer'
  )
  await expect(answer.getByRole('link', { name: '위험 링크' })).toHaveCount(0)
  await expect(answer.locator('img, script')).toHaveCount(0)
  await expect(answer.locator('pre code')).toContainText('const longLine')
  await expect(
    answer
      .locator('pre code span')
      .filter({ hasText: /^const$/ })
      .last()
  ).toHaveCount(1)
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await answer.getByRole('button', { name: '코드 복사', exact: true }).click()
  await expect(answer.getByRole('status')).toHaveText('복사됨')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('const longLine')

  await expect(page.getByRole('article', { name: '내 질문' })).toContainText('**질문 원문**')
  await page.screenshot({ path: '/tmp/graphgrep-markdown-desktop.png', fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(answer.getByRole('table')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  )
  await page.screenshot({ path: '/tmp/graphgrep-markdown-mobile.png', fullPage: true })
})
