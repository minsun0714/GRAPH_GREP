import { test, expect } from '@playwright/test'

test.use({ channel: 'chrome' })

const BASE_URL = process.env.GUEST_TEST_URL ?? 'http://localhost:3000'

test.beforeEach(async ({ page }) => {
  await page.goto(BASE_URL)
})

test.afterEach(async ({ context }) => {
  await context.request.delete(`${BASE_URL}/api/draft`, { headers: { Origin: BASE_URL } })
})

test('예시 탐색, 문단 포커스, 대화 스크롤과 초안 유지', async ({ page }) => {
  await page.getByLabel('질문 입력').fill('HTTPS가 궁금해요')
  await page.getByRole('button', { name: '예시 대화 둘러보기', exact: true }).click()
  const conversation = page.locator('div.overflow-y-auto').first()
  await conversation.evaluate((element) => {
    element.scrollTop = 180
  })
  await page.getByRole('button', { name: 'TCP 설명 열기' }).click()
  await expect(page.getByRole('article')).toBeFocused()
  await expect(page.getByRole('button', { name: 'TCP 설명 열기' })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  await page.getByRole('button', { name: '대화로 돌아가기' }).click()
  await expect.poll(() => conversation.evaluate((element) => element.scrollTop)).toBe(180)
  await page.getByRole('button', { name: '내 질문으로 돌아가기' }).click()
  await expect(page.getByLabel('질문 입력')).toBeFocused()
  await expect(page.getByLabel('질문 입력')).toHaveValue('HTTPS가 궁금해요')
})

for (const intent of ['send', 'restore'] as const) {
  test(`${intent} 로그인 왕복과 새로고침 복원`, async ({ page }) => {
    await page.getByLabel('질문 입력').fill('질문을 보존해 주세요')
    const name = intent === 'send' ? '로그인하고 질문하기' : '로그인'
    await page.getByRole('button', { name, exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`/login\\?intent=${intent}&returnTo=%2F$`))
    await expect(page.getByRole('button', { name: 'Google로 계속하기' })).toBeEnabled()
    await page.reload()
    await page.getByRole('link', { name: '체험으로 돌아가기' }).click()
    await expect(page.getByLabel('질문 입력')).toHaveValue('질문을 보존해 주세요')
  })
}

test('모바일 키보드 탐색, reduced motion, 가로 넘침 없음', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('button', { name: '예시 대화 둘러보기', exact: true }).click()
  await page.getByRole('button', { name: '그래프', exact: true }).click()
  await page.getByRole('button', { name: 'DNS 설명 열기' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('article')).toBeFocused()
  await expect(page.getByRole('article')).toHaveCSS('animation-name', 'none')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('공백 전송 방지와 저장 실패 시 입력 보존', async ({ page }) => {
  const input = page.getByLabel('질문 입력')
  await input.fill('   ')
  await expect(page.getByRole('button', { name: '로그인하고 질문하기' })).toBeDisabled()
  await input.fill('잃으면 안 되는 질문')
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new Error('Storage blocked')
    }
  })
  await page.getByRole('button', { name: '로그인하고 질문하기' }).click()
  await expect(page.locator('p[role="alert"]')).toContainText('이동하지 않았어요')
  await expect(input).toHaveValue('잃으면 안 되는 질문')
  await expect(page).toHaveURL(`${BASE_URL}/`)
})

test('외부 returnTo를 무시한다', async ({ page }) => {
  await page.goto(`${BASE_URL}/login?returnTo=https://example.com&intent=unknown`)
  await expect(page.getByRole('link', { name: '체험으로 돌아가기' })).toHaveAttribute('href', '/')
})

test('빈 채팅에서 추천 질문은 입력만 채우며 기존 초안을 보호한다', async ({ page }) => {
  await expect(page.getByRole('heading', { name: '어떤 개념이 궁금한가요?' })).toBeVisible()
  await expect(page.getByRole('region', { name: '예시 탐색', exact: true })).toBeHidden()
  await expect(page.getByRole('button', { name: 'TCP 설명 열기' })).toBeHidden()
  await expect(page.getByLabel('질문 입력')).toHaveValue('')
  await page.getByRole('button', { name: 'HTTP와 HTTPS는 어떻게 다른가요?', exact: true }).click()
  await expect(page.getByLabel('질문 입력')).toHaveValue('HTTP와 HTTPS는 어떻게 다른가요?')
  await expect(page.getByLabel('질문 입력')).toBeFocused()
  await page.getByRole('button', { name: 'React의 상태는 어떻게 관리하나요?', exact: true }).click()
  await expect(page.getByLabel('질문 입력')).toHaveValue('HTTP와 HTTPS는 어떻게 다른가요?')
  await expect(page.getByRole('status')).toContainText('작성 중인 질문을 유지했어요')
  await expect(page).toHaveURL(`${BASE_URL}/`)
})

test('예시 탐색 중 로그인 왕복은 위키와 내 초안을 복원한다', async ({ page }) => {
  await page.getByLabel('질문 입력').fill('내 질문은 예시와 달라요')
  await page.getByRole('button', { name: '예시 대화 둘러보기', exact: true }).click()
  await page.getByRole('button', { name: 'TLS 설명 열기' }).click()
  await page.getByRole('button', { name: '로그인', exact: true }).click()
  await expect(page).toHaveURL(/intent=restore/)
  await page.getByRole('link', { name: '체험으로 돌아가기' }).click()
  await expect(page.getByRole('article', { name: 'TLS 예시 위키 문단' })).toBeVisible()
  await page.getByRole('button', { name: '내 질문으로 돌아가기' }).click()
  await expect(page.getByLabel('질문 입력')).toHaveValue('내 질문은 예시와 달라요')
})

test('첫 입력창은 제목 가까이에 있고 예시에서도 초안이 유지된다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const input = page.getByLabel('질문 입력')
  const composer = page.locator('form')
  const bounds = await composer.boundingBox()
  const heading = await page.getByRole('heading', { name: '어떤 개념이 궁금한가요?' }).boundingBox()
  expect(bounds!.y - (heading!.y + heading!.height)).toBeLessThan(120)
  expect(bounds!.y).toBeLessThan(400)
  await input.fill('긴 질문입니다.\n'.repeat(100))
  expect(await input.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
  await page.getByRole('button', { name: '예시 대화 둘러보기', exact: true }).click()
  await expect(input).toBeVisible()
  await expect(input).toHaveValue('긴 질문입니다.\n'.repeat(100))
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('작은 뷰포트와 큰 글씨에서도 입력 및 로그인 진입이 가능하다', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 460 })
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%'
  })
  const input = page.getByLabel('질문 입력')
  await input.fill('작은 화면에서도 질문하기')
  await page.getByRole('button', { name: '로그인하고 질문하기', exact: true }).click()
  await expect(page).toHaveURL(/intent=send/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('로그인 진입 전에 서버 초안에 질문과 intent만 저장한다', async ({ page }) => {
  await page.getByLabel('질문 입력').fill('서버에 보관할 질문')
  const requestPromise = page.waitForRequest(
    (request) => request.url().endsWith('/api/draft') && request.method() === 'POST'
  )
  await page.getByRole('button', { name: '로그인하고 질문하기', exact: true }).click()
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
  await page.getByRole('button', { name: '로그인하고 질문하기', exact: true }).click()
  await expect(page).toHaveURL(/\/login\?/)
  await page.goto(`${BASE_URL}/login?error=AccessDenied`)
  await expect(page.locator('p[role="alert"]')).toContainText('로그인을 완료하지 못했어요')
  await expect(page.getByRole('button', { name: 'Google로 계속하기' })).toBeEnabled()
  await page.getByRole('link', { name: '체험으로 돌아가기' }).click()
  await expect(page.getByLabel('질문 입력')).toHaveValue('취소해도 보관할 질문')
})

test('로그인 상태에서도 질문을 자동 전송하지 않는다', async ({ page }) => {
  await page.route('**/api/me', (route) =>
    route.fulfill({ json: { data: { id: 'test-user', name: '테스트 사용자' } } })
  )
  await page.reload()
  await expect(page.getByText('테스트 사용자 · 로그인됨')).toBeVisible()
  await page.getByLabel('질문 입력').fill('아직 전송하지 마세요')
  await expect(page.getByRole('button', { name: '채팅 연결 준비 중', exact: true })).toBeDisabled()
  await expect(page.getByText('로그인됐어요.', { exact: false })).toBeVisible()
})

test('서버 저장 실패는 이동하지 않고 입력을 보존한다', async ({ page }) => {
  await page.route('**/api/draft', async (route) => {
    if (route.request().method() === 'POST')
      await route.fulfill({ status: 500, json: { error: '서버 오류' } })
    else await route.continue()
  })
  await page.getByLabel('질문 입력').fill('실패해도 남을 질문')
  await page.getByRole('button', { name: '로그인하고 질문하기', exact: true }).click()
  await expect(page.locator('p[role="alert"]')).toContainText('이동하지 않았어요')
  await expect(page.getByLabel('질문 입력')).toHaveValue('실패해도 남을 질문')
})

test('서버 초안이 없어져도 이 탭의 복구 사본을 유지한다', async ({ page }) => {
  await page.getByLabel('질문 입력').fill('만료되어도 탭에 남을 질문')
  await page.getByRole('button', { name: '로그인하고 질문하기', exact: true }).click()
  await expect(page).toHaveURL(/\/login\?/)
  await page.request.delete(`${BASE_URL}/api/draft`, { headers: { Origin: BASE_URL } })
  await page.getByRole('link', { name: '체험으로 돌아가기' }).click()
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
