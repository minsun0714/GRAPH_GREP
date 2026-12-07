import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
const files = process.argv.slice(2)
if (files.length !== 2) throw new Error('Provide exactly one full fixed and one full live v2 run')
const runs = files.map((file) => ({ file, ...JSON.parse(fs.readFileSync(file, 'utf8')) }))
if (
  new Set(runs.map((r) => r.mode)).size !== 2 ||
  !runs.every((r) => ['fixed', 'live'].includes(r.mode))
)
  throw new Error('Expected fixed/live pair')
for (const run of runs) {
  if (
    run.evaluatorVersion !== '2.0.0' ||
    run.stopped ||
    run.selectedCaseIds.length !== 17 ||
    run.results.length !== 17 ||
    new Set(run.results.map((r) => r.id)).size !== 17 ||
    !run.selectedCaseIds.every((id) => run.results.some((r) => r.id === id)) ||
    run.results.some((r) => !r.cleanup || r.status === 'execution-failed')
  )
    throw new Error('Incomplete/unclean run; preserve and inspect rather than silently aggregate')
}
for (const key of [
  'datasetHash',
  'rubricHash',
  'harnessHash',
  'productDiffHash',
  'wikiWorkerHash',
  'provider',
  'chatModel',
  'extractModel',
  'promptHashes',
  'limits',
  'executionConfigHashes',
]) {
  if (new Set(runs.map((r) => JSON.stringify(r[key]))).size !== 1)
    throw new Error(`Mismatched ${key}`)
}
const summary = {
  purpose: 'comparative-before-not-generation-after',
  repetitionsPerMode: 1,
  runs: runs.map((r) => ({
    file: r.file,
    sha256: createHash('sha256').update(fs.readFileSync(r.file)).digest('hex'),
    mode: r.mode,
    selected: 17,
    completed: 17,
    structuralPass: r.results.filter((x) => x.status === 'structural-pass').length,
    ambiguousCases: r.results
      .filter((x) => x.turns.some((t) => t.wikiSelection.status === 'ambiguous'))
      .map((x) => x.id),
    calls: r.calls.length,
    estimatedUsd: r.estimatedUsd,
    cleanup: true,
    failedChecks: r.results.map((x) => ({
      id: x.id,
      failed: Object.entries(x.checks)
        .filter(([, v]) => !v)
        .map(([k]) => k),
    })),
  })),
}
const output = path.join('evals/quality/v2/results', 'comparative-before-summary.json')
fs.writeFileSync(output, JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' })
console.log(output)
