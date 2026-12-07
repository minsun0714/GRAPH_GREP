import { nodeMatches, selectWikiTarget, relationMatches } from './matching'
import { test, expect, vi } from 'vitest'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { datasetSchema, type QualityCase } from '../schema'
import { telemetry, limits } from '../telemetry'

vi.mock('ai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('ai')>()
  const { telemetry, observed, overrides } = await import('../telemetry')
  return {
    ...actual,
    generateText: (options: Parameters<typeof actual.generateText>[0]) =>
      observed(options, () => actual.generateText({ ...options, ...overrides() })),
    generateObject: async (options: Parameters<typeof actual.generateObject>[0]) => {
      if (telemetry.fixture) {
        if (
          !telemetry.injected &&
          ((telemetry.stage === 'extract' && telemetry.fault === 'extraction-timeout') ||
            (telemetry.stage === 'wiki' && telemetry.fault === 'wiki-timeout'))
        ) {
          telemetry.injected = true
          throw new Error('AI_EVAL_INJECTED_TIMEOUT')
        }
        const fixture = telemetry.fixture
        if (telemetry.stage === 'extract')
          return {
            object: {
              concepts: fixture.expected.requiredConcepts.map((names) => ({
                name: names[0],
                canonicalName: names[0],
                description: 'Deterministic recovery fixture',
                isSameAs: null,
              })),
              relations: fixture.expected.relations.map((r) => ({
                source: r.source[0],
                target: r.target[0],
                label: r.labels[0],
                direction: r.direction,
                sourceType: 'extracted',
              })),
            },
          }
        return {
          object: {
            sections: [
              {
                heading: '복구 검증',
                content: fixture.turns[0].fixedAnswer,
                sourceMessageIds: [telemetry.assistantId],
              },
            ],
          },
        }
      }
      return observed(options, () => actual.generateObject({ ...options, ...overrides() }))
    },
  }
})
import { generateText } from 'ai'
import { getModel } from '@/lib/ai/provider'
import { CHAT_SYSTEM_PROMPT } from '@/lib/ai/prompts/chat'
import { prisma } from '@/lib/db'
import { runExtraction } from '@/lib/graph/extract'
import { runWikiJob } from '@/lib/wiki/generate'

const hash = (s: string) => createHash('sha256').update(s).digest('hex')
const mode = process.env.EVAL_MODE ?? 'validate'
const datasetText = readFileSync('evals/quality/dataset.json', 'utf8')
const dataset = datasetSchema.parse(JSON.parse(datasetText))
const runId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${mode}-${randomUUID().slice(0, 6)}`
const results: Array<Record<string, unknown>> = []
const path = `evals/quality/v2/results/${runId}.json`
const promptHashes = Object.fromEntries(
  ['chat', 'extract', 'wiki'].map((name) => [
    name,
    hash(readFileSync(`lib/ai/prompts/${name}.ts`, 'utf8')),
  ])
)
const manifest = {
  runId,
  evaluatorVersion: '2.0.0',
  executionConfigHashes: Object.fromEntries(
    ['scripts/run-quality-eval.mjs', 'vitest.quality.config.ts', 'lib/ai/provider.ts'].map(
      (file) => [file, hash(readFileSync(file, 'utf8'))]
    )
  ),
  productDiffHash: hash(
    execFileSync('git', ['diff', 'HEAD', '--', 'lib', 'app', 'prisma'], { encoding: 'utf8' })
  ),
  wikiWorkerHash: hash(readFileSync('lib/wiki/generate.ts', 'utf8')),
  mode,
  datasetVersion: dataset.version,
  datasetHash: hash(datasetText),
  commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  promptHashes,
  harnessHash: hash(
    readFileSync('evals/quality/v2/pipeline.eval.ts', 'utf8') +
      readFileSync('evals/quality/v2/matching.ts', 'utf8') +
      readFileSync('evals/quality/schema.ts', 'utf8') +
      readFileSync('evals/quality/telemetry.ts', 'utf8')
  ),
  rubricHash: hash(readFileSync('evals/quality/RUBRIC.md', 'utf8')),
  provider: process.env.AI_PROVIDER,
  chatModel: process.env.AI_MODEL,
  extractModel: process.env.AI_EXTRACT_MODEL,
  limits,
  selectedCaseIds: dataset.cases
    .filter((c) => (mode === 'faults' ? c.category === 'failure' : c.category !== 'failure'))
    .slice(0, Number(process.env.EVAL_CASE_LIMIT ?? 20))
    .map((c) => c.id),
  pricing: {
    asOf: '2026-12-07',
    source: 'https://developers.openai.com/api/docs/pricing',
    usdPerMillion: {
      'gpt-4o': { input: 2.5, output: 10 },
      'gpt-4o-mini': { input: 0.15, output: 0.6 },
    },
    note: 'Uncached standard token estimate, not invoice. Failed/aborted calls may still be billed.',
  },
}
function checkpoint() {
  mkdirSync('evals/quality/v2/results', { recursive: true })
  writeFileSync(
    path,
    JSON.stringify(
      {
        ...manifest,
        finishedAt: new Date().toISOString(),
        stopped: telemetry.stopped,
        reservedUsd: telemetry.reservedUsd,
        estimatedUsd: telemetry.calls.reduce((sum, c) => sum + Number(c.estimatedUsd ?? 0), 0),
        results,
        calls: telemetry.calls,
      },
      null,
      2
    ) + '\n'
  )
}

async function evaluateCase(c: QualityCase) {
  telemetry.caseId = c.id
  telemetry.fixture = c.category === 'failure' ? c : undefined
  telemetry.fault = c.fault
  telemetry.injected = false
  const user = await prisma.user.create({ data: { email: `quality-${randomUUID()}@eval.invalid` } })
  const result: Record<string, unknown> = {
    id: c.id,
    isolatedUserId: user.id,
    category: c.category,
    mode,
    status: 'running',
    turns: [],
    cleanup: false,
  }
  results.push(result)
  const seedIds = new Map<string, string>()
  const sessions = new Map<number, string>()
  const answers: Array<{ id: string; sessionId: string; question: string; answer: string }> = []
  const failures: string[] = []
  try {
    for (const seed of c.seeds) {
      const concept = await prisma.concept.create({
        data: {
          userId: user.id,
          canonicalName: seed.name,
          aliases: { create: seed.aliases.map((alias) => ({ alias })) },
        },
      })
      seedIds.set(seed.name, concept.id)
    }
    for (const [index, turn] of c.turns.entries()) {
      let sessionId = sessions.get(turn.session)
      if (!sessionId) {
        sessionId = (
          await prisma.learningSession.create({
            data: { userId: user.id, title: `Eval ${c.id} ${turn.session}` },
          })
        ).id
        sessions.set(turn.session, sessionId)
      }
      let answer = turn.fixedAnswer
      if (mode === 'live') {
        telemetry.stage = 'chat'
        const history = answers
          .filter((a) => a.sessionId === sessionId)
          .flatMap((a) => [
            { role: 'user' as const, content: a.question },
            { role: 'assistant' as const, content: a.answer },
          ])
        answer = (
          await generateText({
            model: getModel('chat'),
            system: CHAT_SYSTEM_PROMPT,
            messages: [...history, { role: 'user', content: turn.question }],
          })
        ).text
      }
      const baseTime = Date.now() + index * 10
      const question = await prisma.message.create({
        data: { sessionId, role: 'user', content: turn.question, createdAt: new Date(baseTime) },
      })
      const assistant = await prisma.message.create({
        data: {
          sessionId,
          role: 'assistant',
          content: answer,
          extractionStatus: 'pending',
          createdAt: new Date(baseTime + 1),
        },
      })
      answers.push({ id: assistant.id, sessionId, question: turn.question, answer })
      const extraction = await prisma.extraction.create({
        data: {
          userId: user.id,
          sessionId,
          userMessageId: question.id,
          assistantMessageId: assistant.id,
        },
      })
      telemetry.stage = 'extract'
      telemetry.assistantId = assistant.id
      if (c.fault === 'duplicate-delivery')
        await Promise.all([runExtraction(extraction.id), runExtraction(extraction.id)])
      else await runExtraction(extraction.id)
      let extracted = await prisma.extraction.findUniqueOrThrow({ where: { id: extraction.id } })
      if (c.fault === 'extraction-timeout') {
        expect(extracted.status).toBe('failed')
        expect(await prisma.sessionConcept.count({ where: { sessionId } })).toBe(0)
        await prisma.extraction.update({
          where: { id: extraction.id },
          data: { status: 'pending' },
        })
        await runExtraction(extraction.id)
        extracted = await prisma.extraction.findUniqueOrThrow({ where: { id: extraction.id } })
      }
      if (extracted.status !== 'done')
        throw new Error(`Extraction:${extracted.status}:${extracted.errorCode}`)
      const concepts = await prisma.concept.findMany({
        where: { userId: user.id, sessionConcepts: { some: { sessionId } } },
        include: { aliases: true },
      })
      const selection = selectWikiTarget(c, concepts)
      const target = selection.target
      let wikiStatus = 'target-missing'
      if (target) {
        // Same save semantics, service-level job execution; tags/UI/HTTP idempotency are outside this evaluator.
        await prisma.concept.update({ where: { id: target.id }, data: { savedAt: new Date() } })
        const job = await prisma.wikiJob.create({
          data: { userId: user.id, conceptId: target.id, sessionId, idempotencyKey: randomUUID() },
        })
        telemetry.stage = 'wiki'
        if (c.fault === 'duplicate-delivery')
          await Promise.all([runWikiJob(job.id), runWikiJob(job.id)])
        else await runWikiJob(job.id)
        let current = await prisma.wikiJob.findUniqueOrThrow({ where: { id: job.id } })
        if (c.fault === 'wiki-timeout') {
          expect(current.status).toBe('failed')
          expect(await prisma.wiki.count({ where: { userId: user.id } })).toBe(0)
          await prisma.wikiJob.update({ where: { id: job.id }, data: { status: 'pending' } })
          await runWikiJob(job.id)
          current = await prisma.wikiJob.findUniqueOrThrow({ where: { id: job.id } })
        }
        wikiStatus = current.status
        if (wikiStatus !== 'completed') failures.push(`wiki:${current.errorCode ?? wikiStatus}`)
      } else failures.push(`wiki-target-${selection.status}`)
      ;(result.turns as unknown[]).push({
        session: turn.session,
        question: turn.question,
        answer,
        extractionStatus: extracted.status,
        wikiStatus,
        wikiSelection: { status: selection.status, ...selection.evidence },
      })
    }
    const nodes = await prisma.concept.findMany({
      where: { userId: user.id },
      include: { aliases: true, sessionConcepts: true },
    })
    const edges = await prisma.conceptRelation.findMany({
      where: { userId: user.id },
      include: {
        sourceConcept: { include: { aliases: true } },
        targetConcept: { include: { aliases: true } },
      },
    })
    const wikis = await prisma.wiki.findMany({
      where: { userId: user.id },
      include: {
        sections: {
          orderBy: { order: 'asc' },
          include: { sources: { include: { message: true } } },
        },
        sources: true,
      },
    })
    const activeNodes = nodes.filter((n) => n.sessionConcepts.length > 0)
    const required = c.expected.requiredConcepts.map((names) => ({
      names,
      found: activeNodes.filter((n) => nodeMatches(c.id, n, names)).map((n) => n.canonicalName),
    }))
    const relations = c.expected.relations.map((r) => ({
      ...r,
      found: edges.some((e) => relationMatches(c.id, e, r)),
    }))
    const reuse = c.expected.reuseSeeds.map((name) => ({
      name,
      reused: activeNodes.some((n) => n.id === seedIds.get(name)),
    }))
    const citations = wikis
      .flatMap((w) => w.sections.flatMap((s) => s.sources))
      .map((source) => ({
        messageId: source.messageId,
        valid:
          answers.some((a) => a.id === source.messageId && a.sessionId === source.sessionId) &&
          source.message?.role === 'assistant',
      }))
    const rawInvalidCitations = telemetry.calls
      .filter((call) => call.caseId === c.id && call.stage === 'wiki')
      .flatMap((call) => {
        const output = call.output as
          { sections?: Array<{ sourceMessageIds: string[] }> } | undefined
        // Each call's prompt lists the permitted assistant IDs for that session.
        const prompt = JSON.stringify(call.input)
        return (output?.sections ?? []).flatMap((s) =>
          s.sourceMessageIds.filter(
            (id) => !answers.some((a) => a.id === id) || !prompt.includes(id)
          )
        )
      })
    const checks = {
      wikiTargetUnambiguous: !(result.turns as Array<{ wikiSelection: { status: string } }>).some(
        (t) => t.wikiSelection.status === 'ambiguous'
      ),
      requiredConcepts: required.every((r) => r.found.length > 0),
      expectedRelations: relations.every((r) => r.found),
      reuse: reuse.every((r) => r.reused),
      knownAliasDuplicates: required.every((r) => r.found.length <= 1),
      wikiProduced: wikis.length > 0 && wikis.every((w) => w.sections.length > 0),
      citationIntegrity: citations.every((c) => c.valid) && rawInvalidCitations.length === 0,
      completed: failures.length === 0,
    }
    if (c.category === 'failure') {
      expect(await prisma.extraction.count({ where: { userId: user.id } })).toBe(c.turns.length)
      expect(wikis).toHaveLength(1)
      expect(checks.completed).toBe(true)
      expect(checks.knownAliasDuplicates).toBe(true)
    }
    result.status = Object.values(checks).every(Boolean) ? 'structural-pass' : 'structural-fail'
    result.checks = checks
    result.required = required
    result.relations = relations
    result.reuse = reuse
    result.rawInvalidCitations = rawInvalidCitations
    result.uncitedSections = wikis.flatMap((w) =>
      w.sections.filter((s) => s.sources.length === 0)
    ).length
    result.nodes = nodes.map((n) => ({
      id: n.id,
      name: n.canonicalName,
      description: n.description,
      aliases: n.aliases.map((a) => a.alias),
      sessions: n.sessionConcepts.map((s) => s.sessionId),
    }))
    result.edges = edges.map((e) => ({
      source: e.sourceConcept.canonicalName,
      target: e.targetConcept.canonicalName,
      label: e.label,
      direction: e.direction,
    }))
    result.wikis = wikis
    result.sources = answers
    result.semanticReview = 'pending'
    result.failures = failures
  } catch (error) {
    result.status = 'execution-failed'
    result.error = error instanceof Error ? error.message.slice(0, 500) : 'unknown'
  } finally {
    await prisma.user.delete({ where: { id: user.id } })
    result.cleanup = (await prisma.user.count({ where: { id: user.id } })) === 0
    telemetry.fixture = undefined
    checkpoint()
    console.log(`${mode} ${c.id}: ${result.status}`)
  }
}

test('versioned quality evaluation', async () => {
  if (mode === 'validate') {
    console.log('Validated 20 scenarios', hash(datasetText))
    return
  }
  const lock = JSON.parse(readFileSync('evals/quality/dataset.lock.json', 'utf8'))
  expect(hash(datasetText), 'Dataset must match pre-run frozen hash').toBe(lock.sha256)
  expect(
    hash(readFileSync('evals/quality/RUBRIC.md', 'utf8')),
    'Rubric must match pre-run frozen hash'
  ).toBe(lock.rubricSha256)
  const selected = dataset.cases
    .filter((c) => (mode === 'faults' ? c.category === 'failure' : c.category !== 'failure'))
    .slice(0, Number(process.env.EVAL_CASE_LIMIT ?? 20))
  try {
    for (const c of selected) {
      if (telemetry.stopped) break
      await evaluateCase(c)
    }
  } finally {
    checkpoint()
    await prisma.$disconnect()
  }
  console.log(`Report: ${path}`)
  expect(results.length, 'Run stopped before all selected cases').toBe(selected.length)
  expect(
    results.filter((r) => r.status === 'execution-failed'),
    'Execution failures; see report'
  ).toHaveLength(0)
  expect(
    results.every((r) => r.cleanup === true),
    'Cleanup failed'
  ).toBe(true)
  // Structural quality failures are measured results, not harness failures.
})
