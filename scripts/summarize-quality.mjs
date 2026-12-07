import fs from 'node:fs'
const files = process.argv.slice(2)
if (!files.length)
  throw new Error('Pass result JSON files explicitly; smoke runs are not full baselines.')
const runs = files.map((file) => ({ file, ...JSON.parse(fs.readFileSync(file, 'utf8')) }))
const hashes = new Set(runs.map((run) => run.datasetHash))
if (hashes.size !== 1) throw new Error('Cannot aggregate different frozen datasets')
const lines = [
  '# Generation quality baseline',
  '',
  `Generated ${new Date().toISOString()}`,
  `Dataset SHA-256: \`${runs[0].datasetHash}\``,
  '',
  'Structural proxies only. Semantic judgment is recorded separately; execution success is not a quality pass.',
  '',
  '| Mode | Completed / selected | Structural pass | Execution failures | Calls | Input tokens | Output tokens | Estimated USD | Cleanup |',
  '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
]
for (const run of runs) {
  const tokens = (field) =>
    run.calls.reduce((sum, call) => sum + Number(call.usage?.[field] ?? 0), 0)
  lines.push(
    `| ${run.mode} | ${run.results.length}/${run.selectedCaseIds?.length ?? '?'} | ${run.results.filter((r) => r.status === 'structural-pass').length} | ${run.results.filter((r) => r.status === 'execution-failed').length} | ${run.calls.length} | ${tokens('inputTokens')} | ${tokens('outputTokens')} | ${run.estimatedUsd.toFixed(6)} | ${run.results.every((r) => r.cleanup) ? 'all removed' : 'CHECK'} |`
  )
}
for (const run of runs) {
  lines.push(
    '',
    `## ${run.mode}`,
    `Artifact: [${run.file.split('/').pop()}](${run.file.split('/').pop()})`,
    '',
    '| Case | Result | Failing checks / error | Uncited wiki sections |',
    '| --- | --- | --- | --- |'
  )
  for (const result of run.results)
    lines.push(
      `| ${result.id} | ${result.status} | ${
        result.error ??
        Object.entries(result.checks ?? {})
          .filter(([, v]) => !v)
          .map(([key]) => key)
          .join(', ')
      } | ${result.uncitedSections ?? '—'} |`
    )
  lines.push(
    '',
    'No expectation updates were made from these outputs. Uncited sections and unexpected relations require semantic review. Token cost excludes unknown usage on failed calls and is not an invoice.'
  )
}
fs.writeFileSync('evals/quality/results/BASELINE.md', lines.join('\n') + '\n')
console.log('evals/quality/results/BASELINE.md')
