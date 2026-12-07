import { test, expect } from '@playwright/test'

test.use({ channel: 'chrome' })

const BASE_URL = process.env.GUEST_TEST_URL ?? 'http://localhost:3000'

test.beforeEach(async ({ page }) => {
  await page.goto(BASE_URL)
})

test.afterEach(async ({ context }) => {
  await context.request.delete(`${BASE_URL}/api/draft`, { headers: { Origin: BASE_URL } })
})

for (const intent of ['send', 'restore'] as const) {
  test(`${intent} 로그인 왕복과 새로고침 복원`, async ({ page }) => {
    await page.getByLabel('질문 입력').fill('질문을 보존해 주세요')
    const name = intent === 'send' ? '전송' : '로그인'
    await page.getByRole('button', { name, exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`/login\\?intent=${intent}&returnTo=%2F$`))
    await expect(page.getByRole('button', { name: 'Google로 계속하기' })).toBeEnabled()
    await page.reload()
    await page.goBack()
    await expect(page.getByLabel('질문 입력')).toHaveValue('질문을 보존해 주세요')
  })
}

test('공백 전송 방지와 저장 실패 시 입력 보존', async ({ page }) => {
  const input = page.getByLabel('질문 입력')
  await input.fill('   ')
  await expect(page.getByRole('button', { name: '전송', exact: true })).toBeDisabled()
  await input.fill('잃으면 안 되는 질문')
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new Error('Storage blocked')
    }
  })
  await page.getByRole('button', { name: '전송', exact: true }).click()
  await expect(page.getByRole('alert').filter({ hasText: '이동하지 않았어요' })).toContainText(
    '이동하지 않았어요'
  )
  await expect(input).toHaveValue('잃으면 안 되는 질문')
  await expect(page).toHaveURL(`${BASE_URL}/`)
})

test('키워드 체험은 초안을 보존하고 실제 렌더러로 표시한다', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (request) => {
    if (/\/api\/(chat|concepts|wiki|graph|sessions)/.test(request.url()))
      requests.push(request.url())
  })
  await expect(page.getByRole('heading', { name: '나중에 알아보려던 키워드.' })).toBeVisible()
  await page.getByLabel('질문 입력').fill('작성 중인 질문')
  await page.getByRole('button', { name: '임베딩', exact: true }).click()
  await expect(page.getByRole('article', { name: 'AI 답변' })).toContainText('숫자 벡터')
  await page.getByRole('tab', { name: '위키', exact: true }).click()
  await expect(page.locator('[data-section-key="embedding-definition"]')).toContainText('숫자 벡터')
  await page.getByRole('tab', { name: '그래프', exact: true }).click()
  await expect(page.getByTestId('knowledge-graph').locator('.react-flow__node')).toHaveCount(4)
  await page.locator('.react-flow__node').filter({ hasText: '임베딩' }).click()
  await expect(page.locator('.landing-graph-description')).toContainText('임베딩:')
  await expect(page.getByLabel('질문 입력')).toHaveValue('작성 중인 질문')
  expect(requests).toEqual([])
})

test('모바일 캐러셀과 긴 입력은 가로 넘침 없이 동작한다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: '다음 키워드 보기' }).click()
  await expect
    .poll(() => page.locator('.landing-rail').evaluate((el) => el.scrollLeft))
    .toBeGreaterThan(0)
  const input = page.getByLabel('질문 입력')
  await input.fill('긴 질문입니다.\n'.repeat(100))
  expect(await input.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('작은 뷰포트와 큰 글씨에서도 입력 및 로그인 진입이 가능하다', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 460 })
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%'
  })
  const input = page.getByLabel('질문 입력')
  await input.fill('작은 화면에서도 질문하기')
  await page.getByRole('button', { name: '전송', exact: true }).click()
  await expect(page).toHaveURL(/intent=send/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('로그인 진입 전에 서버 초안에 질문과 intent만 저장한다', async ({ page }) => {
  await page.getByLabel('질문 입력').fill('서버에 보관할 질문')
  const requestPromise = page.waitForRequest(
    (request) => request.url().endsWith('/api/draft') && request.method() === 'POST'
  )
  await page.getByRole('button', { name: '전송', exact: true }).click()
  expect((await requestPromise).postDataJSON()).toEqual({
    question: '서버에 보관할 질문',
    intent: 'send',
  })
  await expect(page).toHaveURL(/\/login\?/)
  const response = await page.request.get(`${BASE_URL}/api/draft`)
  expect(response.status()).toBe(200)
  expect((await response.json()).data.question).toBe('서버에 보관할 질문')
})

test('빈 질문 헤더 로그인은 서버 초안을 만들지 않는다', async ({ page }) => {
  let posts = 0
  page.on('request', (request) => {
    if (request.url().endsWith('/api/draft') && request.method() === 'POST') posts++
  })
  await page.getByRole('button', { name: '로그인', exact: true }).click()
  await expect(page).toHaveURL(/intent=restore/)
  expect(posts).toBe(0)
})

test('OAuth 실패 안내 후 돌아와도 질문을 유지한다', async ({ page }) => {
  await page.getByLabel('질문 입력').fill('취소해도 보관할 질문')
  await page.getByRole('button', { name: '전송', exact: true }).click()
  await expect(page).toHaveURL(/\/login\?/)
  await page.goto(`${BASE_URL}/login?error=AccessDenied`)
  await expect(page.locator('p[role="alert"]')).toContainText('로그인을 완료하지 못했어요')
  await expect(page.getByRole('button', { name: 'Google로 계속하기' })).toBeEnabled()
  await page.goBack()
  await page.goBack()
  await expect(page.getByLabel('질문 입력')).toHaveValue('취소해도 보관할 질문')
})

test('서버 저장 실패는 이동하지 않고 입력을 보존한다', async ({ page }) => {
  await page.route('**/api/draft', async (route) => {
    if (route.request().method() === 'POST')
      await route.fulfill({ status: 500, json: { error: '서버 오류' } })
    else await route.continue()
  })
  await page.getByLabel('질문 입력').fill('실패해도 남을 질문')
  await page.getByRole('button', { name: '전송', exact: true }).click()
  await expect(page.getByRole('alert').filter({ hasText: '이동하지 않았어요' })).toContainText(
    '이동하지 않았어요'
  )
  await expect(page.getByLabel('질문 입력')).toHaveValue('실패해도 남을 질문')
})

test('서버 초안이 없어져도 이 탭의 복구 사본을 유지한다', async ({ page }) => {
  await page.getByLabel('질문 입력').fill('만료되어도 탭에 남을 질문')
  await page.getByRole('button', { name: '전송', exact: true }).click()
  await expect(page).toHaveURL(/\/login\?/)
  await page.request.delete(`${BASE_URL}/api/draft`, { headers: { Origin: BASE_URL } })
  await page.goBack()
  await expect(page.getByLabel('질문 입력')).toHaveValue('만료되어도 탭에 남을 질문')
})

test('탭 사본이 없으면 쿠키 소유권으로 서버 초안을 복원한다', async ({ page }) => {
  const saved = await page.request.post(`${BASE_URL}/api/draft`, {
    headers: { Origin: BASE_URL },
    data: { question: '서버에서 복원할 질문', intent: 'restore' },
  })
  expect(saved.status()).toBe(201)
  await page.reload()
  await expect(page.getByLabel('질문 입력')).toHaveValue('서버에서 복원할 질문')
})

test('요청 제한과 저장 장애는 질문을 보존하고 로그인으로 이동하지 않는다', async ({ page }) => {
  await page.route('**/api/draft', async (route) => {
    if (route.request().method() !== 'POST')
      return route.fulfill({ status: 404, json: { code: 'DRAFT_NOT_FOUND' } })
    return route.fulfill({
      status: 429,
      headers: { 'Retry-After': '42' },
      json: { code: 'RATE_LIMITED' },
    })
  })
  await page.goto(BASE_URL)
  await page.getByRole('textbox', { name: '질문 입력' }).fill('제한되어도 보존할 질문')
  await page.getByRole('button', { name: '전송', exact: true }).click()
  await expect(page.getByRole('alert').filter({ hasText: '42초 후' })).toBeVisible()
  await expect(page).toHaveURL(`${BASE_URL}/`)
  await page.reload()
  await expect(page.getByRole('textbox', { name: '질문 입력' })).toHaveValue(
    '제한되어도 보존할 질문'
  )
  await page.route('**/api/draft', (route) =>
    route.fulfill({ status: 503, json: { code: 'RATE_LIMIT_UNAVAILABLE' } })
  )
  await page.getByRole('button', { name: '전송', exact: true }).click()
  await expect(
    page.getByRole('alert').filter({ hasText: '지금은 질문을 저장할 수 없어요' })
  ).toBeVisible()
  await expect(page.getByRole('textbox', { name: '질문 입력' })).toHaveValue(
    '제한되어도 보존할 질문'
  )
})
