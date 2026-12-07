import fs from 'node:fs'
const dataset = JSON.parse(fs.readFileSync('evals/quality/dataset.json', 'utf8'))
const files = process.argv.slice(2)
if (!files.length) throw new Error('Pass completed result JSON files')
const bundle = files.map((file) => {
  const run = JSON.parse(fs.readFileSync(file, 'utf8'))
  return {
    mode: run.mode,
    datasetHash: run.datasetHash,
    harnessHash: run.harnessHash,
    cases: run.results.map((r) => ({
      id: r.id,
      status: r.status,
      checks: r.checks,
      error: r.error,
      failures: r.failures,
      rawInvalidCitations: r.rawInvalidCitations,
      failedWikiOutput:
        r.checks?.citationIntegrity === false || r.failures?.some((f) => f.startsWith('wiki:'))
          ? run.calls
              .filter((call) => call.caseId === r.id && call.stage === 'wiki')
              .map((call) => call.output)
          : undefined,
      expected: dataset.cases.find((c) => c.id === r.id)?.expected,
      turns: r.turns,
      nodes: r.nodes,
      edges: r.edges,
      wikis: r.wikis?.map((w) => ({
        sections: w.sections.map((s) => ({
          heading: s.heading,
          content: s.content,
          citations: s.sources.map((src) => ({ text: src.message?.content, id: src.messageId })),
        })),
      })),
      uncitedSections: r.uncitedSections,
    })),
  }
})
fs.writeFileSync('evals/quality/results/review-bundle.json', JSON.stringify(bundle, null, 2) + '\n')
