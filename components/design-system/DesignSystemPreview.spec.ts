import { test, expect } from '@playwright/test'
import { loadEnvConfig } from '@next/env'
import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db'

loadEnvConfig(process.cwd())

test.use({ channel: 'chrome' })
const BASE_URL = process.env.GUEST_TEST_URL ?? 'http://localhost:3000'

let userId: string

test.beforeEach(async ({ context }) => {
  const user = await prisma.user.create({
    data: { email: `design-${randomUUID()}@example.invalid` },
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
      url: BASE_URL,
      httpOnly: true,
      sameSite: 'Lax',
    },
  ])
})
test.afterEach(async () => {
  if (userId) await prisma.user.delete({ where: { id: userId } })
})

test('새 토큰은 디자인 시스템에만 적용한다', async ({ page }) => {
  await page.goto(`${BASE_URL}/design-system`)
  await expect(page.locator('.gg-system')).toHaveCSS('background-color', 'rgb(250, 250, 250)')
  await expect(page.getByRole('button', { name: '질문하기', exact: true })).toHaveCSS(
    'background-color',
    'rgb(32, 32, 36)'
  )
  await page.goto(BASE_URL)
  await expect(page.locator('.gg-system')).toHaveCSS('background-color', 'rgb(247, 248, 246)')
})

test('노드 선택, 위키 포커스, 대화 복귀와 키보드 탭 전환', async ({ page }) => {
  await page.goto(`${BASE_URL}/design-system`)
  await page.getByRole('button', { name: 'TLS 설명 열기' }).click()
  await expect(page.getByRole('article', { name: 'TLS 위키 설명' })).toBeFocused()
  await expect(page.getByRole('button', { name: 'TLS 설명 열기' })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  await page.getByRole('button', { name: '대화로 돌아가기' }).click()
  await expect(page.getByRole('article')).toHaveCount(0)
  await page.getByRole('tab', { name: '대화', exact: true }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('tab', { name: '그래프', exact: true })).toBeFocused()
  await expect(page.getByRole('tabpanel')).toContainText('그래프')
})

test('모바일 오버플로와 인증 안내 닫기', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${BASE_URL}/design-system`)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('textbox', { name: '기술 질문' }).fill('테스트 질문')
  await page.getByRole('button', { name: '질문 전송', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).not.toBeVisible()
})
