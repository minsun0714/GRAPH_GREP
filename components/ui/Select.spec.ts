import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db'
const BASE = process.env.WIKI_TEST_URL ?? 'http://localhost:3000'
test.use({ channel: 'chrome', viewport: { width: 1440, height: 1000 } })
let userId = ''
test.beforeEach(async ({ context }) => {
  const user = await prisma.user.create({
    data: { email: `select-${randomUUID()}@example.invalid`, name: '선택 입력 검증' },
  })
  userId = user.id
  const sessionToken = randomUUID()
  await prisma.session.create({
    data: { userId, sessionToken, expires: new Date(Date.now() + 3600000) },
  })
  await context.addCookies([
    {
      name: 'authjs.session-token',
      value: sessionToken,
      url: BASE,
      httpOnly: true,
      sameSite: 'Lax',
    },
  ])
})
test.afterEach(async () => {
  if (userId) await prisma.user.delete({ where: { id: userId } })
})

test('keyboard selection skips disabled options, supports typeahead, clear, Escape and outside click', async ({
  page,
}) => {
  await page.goto(`${BASE}/design-system/select`)
  const select = page.getByRole('combobox', { name: '출처 선택', exact: true })
  await select.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('listbox')).toBeVisible()
  await page.getByRole('option', { name: 'React 상태와 렌더링' }).focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('option', { name: '네트워크와 HTTP' })).toBeFocused()
  await expect(page.getByRole('option', { name: '네트워크와 HTTP' })).toHaveCSS(
    'outline-style',
    'none'
  )
  await page.keyboard.press('Enter')
  await expect(select).toContainText('네트워크와 HTTP')
  await expect(select).toBeFocused()
  await select.press('ArrowDown')
  await page.keyboard.type('React')
  await expect(page.getByRole('option', { name: 'React 상태와 렌더링' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(select).toContainText('React 상태와 렌더링')
  await select.click()
  await expect(page.getByRole('option', { name: 'React 상태와 렌더링' })).toHaveAttribute(
    'aria-selected',
    'true'
  )
  await page.keyboard.press('Escape')
  await expect(select).toBeFocused()
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await select.click()
  await page.mouse.click(10, 10)
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await select.click()
  await page.getByRole('option', { name: '선택 해제', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('선택 값: 없음')
})

test('disabled, empty, required and error states retain accessible labels and descriptions', async ({
  page,
}) => {
  await page.goto(`${BASE}/design-system/select`)
  await expect(page.getByRole('combobox', { name: '사용할 수 없는 선택' })).toBeDisabled()
  const empty = page.getByRole('combobox', { name: '출처가 없는 선택' })
  await expect(empty).toBeDisabled()
  await expect(empty).toContainText('선택 가능한 항목이 없어요')
  const required = page.getByRole('combobox', { name: '필수 출처' })
  await expect(required).toHaveAttribute('aria-required', 'true')
  await expect(required).toHaveAttribute('aria-invalid', 'true')
  await expect(required).toHaveAccessibleDescription('출처를 하나 선택해 주세요.')
  await required.click()
  await expect(page.getByRole('option', { name: '선택 해제', exact: true })).toHaveCount(0)
  await page.getByRole('option', { name: 'React 상태와 렌더링' }).click()
  await expect(required).toHaveAttribute('aria-invalid', 'false')
  await expect(
    page.getByRole('alert').filter({ hasText: '출처를 하나 선택해 주세요.' })
  ).toHaveCount(0)
})

test('long labels and scrollable popups stay inside desktop and narrow mobile viewports', async ({
  page,
}) => {
  await page.goto(`${BASE}/design-system/select`)
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    const select = page.getByRole('combobox', { name: '출처 선택', exact: true })
    await select.click()
    const long = page.getByRole('option', { name: /^아주 긴 대화/ })
    await long.scrollIntoViewIfNeeded()
    const popup = await page.getByRole('listbox').boundingBox()
    expect(popup).not.toBeNull()
    expect(popup!.x).toBeGreaterThanOrEqual(0)
    expect(popup!.x + popup!.width).toBeLessThanOrEqual(width)
    expect(popup!.y + popup!.height).toBeLessThanOrEqual(845)
    await page.screenshot({ path: `/tmp/select-open-${width}.png` })
    await long.click()
    await expect(select).toContainText('아주 긴 대화 제목')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await select.click()
    await page.getByRole('option', { name: '출처 대화 24', exact: true }).scrollIntoViewIfNeeded()
    await page.getByRole('option', { name: '출처 대화 24', exact: true }).click()
    await expect(select).toContainText('출처 대화 24')
  }
})
