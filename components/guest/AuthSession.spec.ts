import { test, expect } from '@playwright/test'
import { loadEnvConfig } from '@next/env'
import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db'

loadEnvConfig(process.cwd())
test.use({ channel: 'chrome' })
const BASE_URL = process.env.GUEST_TEST_URL ?? 'http://localhost:3000'
let userId: string
let sessionToken: string

test.beforeEach(async ({ context }) => {
  const user = await prisma.user.create({
    data: { email: `e2e-${randomUUID()}@example.invalid`, name: '인증 연결 테스트' },
  })
  userId = user.id
  sessionToken = randomUUID()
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

test('실제 DB 세션으로 로그인 상태를 표시하고 로그인 화면 재진입을 막는다', async ({ page }) => {
  await page.goto(BASE_URL)
  await expect(page.getByText('인증 연결 테스트 · 로그인됨')).toBeVisible()
  await expect(page.getByRole('button', { name: '채팅 연결 준비 중', exact: true })).toBeDisabled()
  await page.goto(`${BASE_URL}/login`)
  await expect(page).toHaveURL(`${BASE_URL}/`)
  await expect(page.getByText('인증 연결 테스트 · 로그인됨')).toBeVisible()
})
