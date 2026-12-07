import { test, expect as baseExpect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db'

const expect = baseExpect.configure({ timeout: 20000 })
const BASE = process.env.GRAPH_TEST_URL ?? 'http://localhost:3000'
test.use({ channel: 'chrome', viewport: { width: 1440, height: 1000 } })
test.setTimeout(90000)
let userId: string
let sessionId: string
let questionId: string
let answerId: string
let ids: string[]
test.beforeEach(async ({ context, page }) => {
  userId = (
    await prisma.user.create({
      data: { email: `manual-${randomUUID()}@example.invalid`, name: '학습자' },
    })
  ).id
  const token = randomUUID()
  await prisma.session.create({
    data: { userId, sessionToken: token, expires: new Date(Date.now() + 3600000) },
  })
  await context.addCookies([
    { name: 'authjs.session-token', value: token, url: BASE, httpOnly: true, sameSite: 'Lax' },
  ])
  sessionId = (
    await prisma.learningSession.create({ data: { userId, title: '브라우저는 어떻게 연결될까?' } })
  ).id
  questionId = (
    await prisma.message.create({
      data: { sessionId, role: 'user', content: '웹사이트에 접속하면 DNS와 TCP는 어떤 역할을 해?' },
    })
  ).id
  answerId = (
    await prisma.message.create({
      data: {
        sessionId,
        role: 'assistant',
        content:
          'DNS는 도메인을 IP 주소로 바꾸고, TCP는 서버와 신뢰할 수 있는 연결을 맺어요. HTTP는 이 연결을 통해 요청과 응답을 주고받아요.',
      },
    })
  ).id
  await prisma.generation.create({
    data: {
      userId,
      sessionId,
      userMessageId: questionId,
      assistantMessageId: answerId,
      status: 'completed',
    },
  })
  ids = []
  // Model the asynchronous acceptance boundary without calling a paid AI provider.
  // Atomic persistence is independently tested against the real API transaction.
  await page.route(`**/api/sessions/${sessionId}/graph/selection`, async (route) => {
    const selected = route.request().postDataJSON().conceptIds as string[]
    const data = await prisma.$transaction(async (tx) => {
      await tx.concept.updateMany({
        where: { userId, id: { in: selected } },
        data: { savedAt: new Date() },
      })
      await tx.conceptRelation.updateMany({
        where: {
          userId,
          sessionId,
          sourceConcept: { savedAt: { not: null } },
          targetConcept: { savedAt: { not: null } },
        },
        data: { savedAt: new Date() },
      })
      const missing = await tx.concept.findMany({
        where: { userId, id: { in: selected }, wiki: { is: null } },
      })
      await tx.wikiJob.createMany({
        data: missing.map((node) => ({
          userId,
          conceptId: node.id,
          sessionId,
          status: 'running',
          idempotencyKey: `fixture:${node.id}`,
        })),
        skipDuplicates: true,
      })
      const jobs = await tx.wikiJob.findMany({
        where: { userId, conceptId: { in: selected }, status: 'running' },
      })
      return { conceptIds: selected, jobs }
    })
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data }),
    })
  })
})
test.afterEach(async () => {
  await prisma.user.delete({ where: { id: userId } })
})
async function seedGraph() {
  for (const canonicalName of ['DNS', 'TCP', 'HTTP']) {
    ids.push(
      (
        await prisma.concept.create({
          data: {
            userId,
            canonicalName,
            description: `${canonicalName}의 역할을 살펴보세요.`,
            sessionConcepts: { create: { sessionId } },
          },
        })
      ).id
    )
  }
  await prisma.extraction.create({
    data: {
      userId,
      sessionId,
      userMessageId: questionId,
      assistantMessageId: answerId,
      status: 'done',
    },
  })
  await prisma.conceptRelation.createMany({
    data: [
      {
        userId,
        sessionId,
        sourceConceptId: ids[2],
        targetConceptId: ids[1],
        label: 'uses',
        direction: 'directed',
      },
      {
        userId,
        sessionId,
        sourceConceptId: ids[1],
        targetConceptId: ids[0],
        label: 'requires',
        direction: 'directed',
      },
    ],
  })
  await prisma.wiki.create({
    data: {
      userId,
      conceptId: ids[0],
      sources: { create: { sessionId } },
      sections: {
        create: [
          {
            stableKey: 'overview',
            heading: 'DNS 개요',
            content: '도메인 이름을 주소로 바꿉니다.',
            order: 0,
          },
          {
            stableKey: 'context',
            heading: '이 대화에서 본 DNS',
            content: 'TCP 연결을 시작하기 전에 서버 주소를 찾습니다.',
            order: 1,
            sources: { create: { sessionId, messageId: answerId } },
          },
        ],
      },
    },
  })
}

test('explicit preparation, curated save, modal wiki and return preserve conversation', async ({
  page,
}) => {
  let requests = 0
  // Only the AI preparation boundary is simulated; graph/read/save/auth use real APIs and DB.
  await page.route(`**/api/sessions/${sessionId}/graph/extract`, async (route) => {
    requests++
    await seedGraph()
    await route.fulfill({
      status: 202,
      contentType: 'application/json',
      body: JSON.stringify({ data: { registeredCount: 1 } }),
    })
  })
  await page.goto(`${BASE}/chat/${sessionId}`)
  const trigger = page.getByRole('button', { name: '대화 정리하기', exact: true })
  await expect(trigger).toBeEnabled()
  await expect(page.getByTestId('knowledge-graph')).toHaveCount(0)
  expect(requests).toBe(0)
  const input = page.getByRole('textbox', { name: /질문/ }).first()
  await input.fill('TLS는 언제 시작해?')
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: '브라우저는 어떻게 연결될까?' })
  await expect(dialog).toBeVisible()
  await expect.poll(() => ids.length).toBe(3)
  await expect(page.getByTestId(`rf__node-${ids[0]}`)).toBeVisible()
  expect(requests).toBe(1)
  await expect(dialog.getByRole('checkbox')).toHaveCount(0)
  let camera = await page.locator('.react-flow__viewport').getAttribute('style')
  await page.getByTestId(`rf__node-${ids[0]}`).getByText('DNS', { exact: true }).click()
  await expect(page.getByRole('region', { name: 'DNS 개념', exact: true })).toBeVisible()
  await expect(page).toHaveURL(`${BASE}/chat/${sessionId}`)
  // Expanding near a canvas boundary may pan enough to reveal the card. Return restores that view.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      )
  )
  camera = await page.locator('.react-flow__viewport').getAttribute('style')
  await page.getByRole('button', { name: '위키 읽기', exact: true }).click()
  await expect(page).toHaveURL(new RegExp('/wiki/' + ids[0]))
  await expect(page.getByRole('heading', { name: '이 대화에서 본 DNS' })).toBeVisible()
  await page.getByRole('button', { name: '위키 메뉴', exact: true }).click()
  await page.getByRole('menuitem', { name: '개념 수정', exact: true }).click()
  await expect(page.getByRole('textbox', { name: '개념명', exact: true })).toHaveValue('DNS')
  await page.getByRole('button', { name: '취소', exact: true }).click()
  await page.goBack()
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('checkbox')).toHaveCount(0)
  await expect(page.locator('.react-flow__viewport')).toHaveAttribute('style', camera!)
  await dialog.getByRole('button', { name: '내 지식에 추가', exact: true }).click()
  await dialog.getByRole('checkbox', { name: 'DNS 선택' }).check()
  await page.getByTestId(`rf__node-${ids[1]}`).getByText('TCP', { exact: true }).click()
  await expect(dialog.getByRole('checkbox', { name: 'TCP 선택' })).toBeChecked()
  await expect(page.getByRole('region', { name: 'TCP 개념' })).toHaveCount(0)
  await dialog.getByRole('button', { name: '선택한 2개 내 지식에 추가', exact: true }).click()
  await expect(dialog.getByRole('status').filter({ hasText: '2개 개념을' })).toBeVisible()
  const global = await page.request.get(`${BASE}/api/graph`)
  const saved = (await global.json()).data
  expect(saved.nodes.map((n: { name: string }) => n.name).sort()).toEqual(['DNS', 'TCP'])
  expect(saved.edges).toHaveLength(1)
  await page.screenshot({ path: '/tmp/graphgrep-manual-desktop.png' })
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await expect(input).toHaveValue('TLS는 언제 시작해?')
  await page.getByRole('button', { name: '그래프 보기', exact: true }).click()
  await expect(dialog).toBeVisible()
  expect(requests).toBe(1)
  await page.setViewportSize({ width: 390, height: 844 })
  await dialog.getByRole('button', { name: '내 지식에 추가', exact: true }).click()
  await expect(dialog.getByRole('checkbox', { name: 'DNS 선택' })).toBeDisabled()
  await expect(dialog.getByRole('checkbox', { name: 'TCP 선택' })).toBeDisabled()
  await dialog.getByRole('checkbox', { name: 'HTTP 선택' }).check()
  await expect(dialog.getByRole('button', { name: '선택한 1개 내 지식에 추가' })).toBeInViewport()
  await page.screenshot({ path: '/tmp/graphgrep-selection-mobile.png' })
  await dialog.getByRole('button', { name: '취소', exact: true }).click()
  await page.getByTestId(`rf__node-${ids[0]}`).getByText('DNS', { exact: true }).click()
  await expect(page.getByRole('region', { name: 'DNS 개념', exact: true })).toBeVisible()
  await expect(page).toHaveURL(`${BASE}/chat/${sessionId}`)
  await page.getByRole('button', { name: '위키 읽기', exact: true }).click()
  await expect(page).toHaveURL(new RegExp('/wiki/' + ids[0]))
  await page.getByRole('button', { name: '대화 그래프로 돌아가기', exact: true }).click()
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('checkbox')).toHaveCount(0)
  await page.screenshot({ path: '/tmp/graphgrep-manual-mobile.png' })
  await dialog.getByRole('button', { name: '그래프 닫기' }).click()
  await page.screenshot({ path: '/tmp/mobile-full-width-graph-button.png' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  )
})

test('existing graph opens without extraction and saved selection survives reload', async ({
  page,
}) => {
  await seedGraph()
  let requests = 0
  page.on('request', (request) => {
    if (request.url().endsWith('/graph/extract')) requests++
  })
  await page.goto(`${BASE}/chat/${sessionId}`)
  await page.getByRole('button', { name: '그래프 보기', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '브라우저는 어떻게 연결될까?' })
  await expect(page.getByTestId(`rf__node-${ids[0]}`)).toBeVisible()
  await dialog.getByRole('button', { name: '내 지식에 추가', exact: true }).click()
  await dialog.getByRole('checkbox', { name: 'HTTP 선택', exact: true }).check()
  await dialog.getByRole('button', { name: '선택한 1개 내 지식에 추가', exact: true }).click()
  await expect(dialog.getByRole('status').filter({ hasText: '1개 개념을' })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: '그래프 보기', exact: true }).click()
  await dialog.getByRole('button', { name: '내 지식에 추가', exact: true }).click()
  await expect(dialog.getByRole('checkbox', { name: 'HTTP 선택', exact: true })).toBeDisabled()
  await dialog.getByRole('button', { name: '취소', exact: true }).click()
  await page.getByTestId(`rf__node-${ids[2]}`).getByText('HTTP', { exact: true }).click()
  await expect(page.getByRole('region', { name: 'HTTP 개념', exact: true })).toContainText(
    '닫아도 계속'
  )
  expect(requests).toBe(0)
  await page.mouse.click(4, 4)
  await expect(dialog).not.toBeVisible()
  await page.getByRole('button', { name: '그래프 보기', exact: true }).click()
  await dialog.getByRole('heading', { name: '브라우저는 어떻게 연결될까?' }).click()
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText('이 대화의 개념', { exact: true })).toHaveCount(0)
  await dialog.getByRole('button', { name: '그래프 닫기' }).click()
  await expect(dialog).not.toBeVisible()
})

test('failed preparation stays in the modal, can retry, and escape restores focus', async ({
  page,
}) => {
  let requests = 0
  await page.route(`**/api/sessions/${sessionId}/graph/extract`, async (route) => {
    requests++
    if (requests === 1) {
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ error: '대화를 정리하지 못했어요. 다시 시도해 주세요.' }),
      })
    } else {
      await seedGraph()
      await route.fulfill({
        status: 202,
        contentType: 'application/json',
        body: JSON.stringify({ data: { registeredCount: 1 } }),
      })
    }
  })
  await page.goto(`${BASE}/chat/${sessionId}`)
  const trigger = page.getByRole('button', { name: '대화 정리하기', exact: true })
  await expect(trigger).toBeEnabled()
  await trigger.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: '브라우저는 어떻게 연결될까?' })
  await expect(dialog.getByRole('alert')).toContainText('다시 시도')
  await dialog.getByRole('button', { name: '대화 정리하기', exact: true }).click()
  await expect.poll(() => ids.length).toBe(3)
  await expect(page.getByTestId(`rf__node-${ids[0]}`)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await expect(page.getByRole('button', { name: '그래프 보기', exact: true })).toBeFocused()
})

test('one action saves knowledge, background failure keeps it, and retry can complete', async ({
  page,
}) => {
  await seedGraph()
  await page.goto(`${BASE}/chat/${sessionId}`)
  await page.getByRole('button', { name: '그래프 보기', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '브라우저는 어떻게 연결될까?' })
  await expect(dialog.getByRole('button', { name: '위키 만들기', exact: true })).toHaveCount(0)
  await dialog.getByRole('button', { name: '내 지식에 추가', exact: true }).click()
  await dialog.getByRole('button', { name: '전체 선택', exact: true }).click()
  await dialog.getByRole('button', { name: '선택한 3개 내 지식에 추가', exact: true }).click()
  await expect(dialog.getByRole('checkbox')).toHaveCount(0)
  const node = page.getByTestId(`rf__node-${ids[1]}`)
  await node.getByText('TCP', { exact: true }).click()
  await expect(node.locator('[data-concept-card]')).toContainText('닫아도 계속')
  await page.keyboard.press('Escape')
  const job = await prisma.wikiJob.findFirstOrThrow({ where: { userId, conceptId: ids[1] } })
  await prisma.wikiJob.update({
    where: { id: job.id },
    data: { status: 'failed', errorCode: 'AI_GENERATION_FAILED' },
  })
  expect((await prisma.concept.findUniqueOrThrow({ where: { id: ids[1] } })).savedAt).not.toBeNull()
  // A fresh page still knows the failure without relying on local job state.
  await page.reload()
  await page.getByRole('button', { name: '그래프 보기', exact: true }).click()
  await node.getByText('TCP', { exact: true }).click()
  const popover = page.getByRole('region', { name: 'TCP 개념' })
  await expect(popover.getByRole('button', { name: '위키 생성 재시도' })).toBeEnabled()
  await page.screenshot({ path: '/tmp/graphgrep-knowledge-failed.png' })
  await page.route(`**/api/wiki/${ids[1]}/generations`, async (route) => {
    const next = await prisma.wikiJob.update({
      where: { id: job.id },
      data: { status: 'running', errorCode: null },
    })
    await route.fulfill({
      status: 202,
      contentType: 'application/json',
      body: JSON.stringify({ data: next }),
    })
  })
  await popover.getByRole('button', { name: '위키 생성 재시도' }).click()
  await expect(popover.getByRole('status')).toContainText('닫아도 계속')
  await page.keyboard.press('Escape')
  await expect(popover).toHaveCount(0)
  const wiki = await prisma.wiki.create({
    data: {
      userId,
      conceptId: ids[1],
      sources: { create: { sessionId } },
      sections: {
        create: {
          stableKey: 'overview',
          heading: 'TCP 개요',
          content: '신뢰할 수 있는 연결을 제공합니다.',
          order: 0,
        },
      },
    },
  })
  await prisma.wikiJob.update({
    where: { id: job.id },
    data: { status: 'completed', result: 'created', wikiId: wiki.id },
  })
  await expect(page).toHaveURL(`${BASE}/chat/${sessionId}`)
  await node.getByText('TCP', { exact: true }).click()
  await popover.getByRole('button', { name: '위키 읽기' }).click()
  await expect(page.getByRole('heading', { name: 'TCP 개요' })).toBeVisible()
})

test('failed knowledge registration preserves selection for retry', async ({ page }) => {
  await seedGraph()
  let attempts = 0
  await page.route(`**/api/sessions/${sessionId}/graph/selection`, async (route) => {
    if (++attempts > 1) return route.fallback()
    await route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ error: '추가하지 못했어요. 다시 시도해 주세요.' }),
    })
  })
  await page.goto(`${BASE}/chat/${sessionId}`)
  await page.getByRole('button', { name: '그래프 보기', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '브라우저는 어떻게 연결될까?' })
  await dialog.getByRole('button', { name: '내 지식에 추가', exact: true }).click()
  await dialog.getByRole('button', { name: '전체 선택' }).click()
  await dialog.getByRole('button', { name: '선택한 3개 내 지식에 추가' }).click()
  await expect(dialog.getByRole('alert')).toContainText('다시 시도')
  await expect(dialog.getByRole('checkbox', { name: 'HTTP 선택' })).toBeChecked()
  expect(await prisma.concept.count({ where: { userId, savedAt: { not: null } } })).toBe(0)
  await dialog.getByRole('button', { name: '선택한 3개 내 지식에 추가' }).click()
  await expect(dialog.getByRole('checkbox')).toHaveCount(0)
  expect(await prisma.wikiJob.count({ where: { userId } })).toBe(2)
})
