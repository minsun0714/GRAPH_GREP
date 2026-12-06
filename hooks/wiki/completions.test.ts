import { describe, it, expect, beforeEach } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import {
  registerBatch,
  restoreBatchRegistry,
  tryResolveBatches,
  WIKI_COMPLETIONS_KEY,
  type WikiBatch,
  type WikiCompletion,
} from './completions'
import type { WikiJob } from './contracts'

function makeClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } })
}

function job(overrides: Partial<WikiJob> & { id: string; conceptId: string }): WikiJob {
  return {
    sessionId: 'sess-1',
    status: 'completed',
    result: 'created',
    wikiId: null,
    errorCode: null,
    ...overrides,
  }
}

function batches(client: QueryClient): WikiBatch[] {
  return client.getQueryData<WikiBatch[]>(['wiki-batch-registry']) ?? []
}

function completions(client: QueryClient): WikiCompletion[] {
  return client.getQueryData<WikiCompletion[]>(WIKI_COMPLETIONS_KEY) ?? []
}

describe('registerBatch', () => {
  it('adds a new batch', () => {
    const client = makeClient()
    registerBatch(client, 'b1', [{ jobId: 'j1', conceptId: 'c1', sessionId: 's1' }], {
      c1: 'React',
    })
    expect(batches(client)).toHaveLength(1)
    expect(batches(client)[0].batchId).toBe('b1')
  })

  it('skips jobs already tracked in another batch (deduplication)', () => {
    const client = makeClient()
    registerBatch(client, 'b1', [{ jobId: 'j1', conceptId: 'c1', sessionId: 's1' }], {
      c1: 'React',
    })
    registerBatch(client, 'b2', [{ jobId: 'j1', conceptId: 'c1', sessionId: 's1' }], {
      c1: 'React',
    })
    // b2 has no new jobs → not added
    expect(batches(client)).toHaveLength(1)
    expect(batches(client)[0].batchId).toBe('b1')
  })

  it('allows a second batch with a different job', () => {
    const client = makeClient()
    registerBatch(client, 'b1', [{ jobId: 'j1', conceptId: 'c1', sessionId: 's1' }], {
      c1: 'React',
    })
    registerBatch(client, 'b2', [{ jobId: 'j2', conceptId: 'c2', sessionId: 's2' }], {
      c2: 'Vue',
    })
    expect(batches(client)).toHaveLength(2)
  })
})

describe('tryResolveBatches', () => {
  let client: QueryClient

  beforeEach(() => {
    client = makeClient()
  })

  it('does not push completion while jobs are still pending', () => {
    registerBatch(
      client,
      'b1',
      [
        { jobId: 'j1', conceptId: 'c1', sessionId: 's1' },
        { jobId: 'j2', conceptId: 'c2', sessionId: 's2' },
      ],
      { c1: 'React', c2: 'Vue' }
    )
    // Only j1 finishes
    tryResolveBatches(client, [job({ id: 'j1', conceptId: 'c1' })])
    expect(completions(client)).toHaveLength(0)
    expect(batches(client)).toHaveLength(1)
  })

  it('pushes completion when all jobs are terminal', () => {
    registerBatch(
      client,
      'b1',
      [
        { jobId: 'j1', conceptId: 'c1', sessionId: 's1' },
        { jobId: 'j2', conceptId: 'c2', sessionId: 's2' },
      ],
      { c1: 'React', c2: 'Vue' }
    )
    tryResolveBatches(client, [
      job({ id: 'j1', conceptId: 'c1', result: 'created' }),
      job({ id: 'j2', conceptId: 'c2', result: 'updated' }),
    ])
    expect(completions(client)).toHaveLength(1)
    expect(completions(client)[0].completed).toHaveLength(2)
    expect(completions(client)[0].failedCount).toBe(0)
    expect(batches(client)).toHaveLength(0)
  })

  it('excludes unchanged results from completed but preserves failedCount', () => {
    registerBatch(
      client,
      'b1',
      [
        { jobId: 'j1', conceptId: 'c1', sessionId: 's1' },
        { jobId: 'j2', conceptId: 'c2', sessionId: 's2' },
        { jobId: 'j3', conceptId: 'c3', sessionId: 's3' },
      ],
      { c1: 'React', c2: 'Vue', c3: 'Node' }
    )
    tryResolveBatches(client, [
      job({ id: 'j1', conceptId: 'c1', result: 'created' }),
      job({ id: 'j2', conceptId: 'c2', result: 'unchanged' }),
      job({ id: 'j3', conceptId: 'c3', status: 'failed', result: null }),
    ])
    const q = completions(client)
    expect(q).toHaveLength(1)
    expect(q[0].completed).toHaveLength(1)
    expect(q[0].completed[0].conceptId).toBe('c1')
    expect(q[0].failedCount).toBe(1)
    expect(batches(client)).toHaveLength(0)
  })

  it('silently discards an all-unchanged batch without pushing to queue', () => {
    registerBatch(client, 'b1', [{ jobId: 'j1', conceptId: 'c1', sessionId: 's1' }], {
      c1: 'React',
    })
    tryResolveBatches(client, [job({ id: 'j1', conceptId: 'c1', result: 'unchanged' })])
    expect(completions(client)).toHaveLength(0)
    expect(batches(client)).toHaveLength(0)
  })

  it('uses conceptNames for title, never raw conceptId', () => {
    registerBatch(client, 'b1', [{ jobId: 'j1', conceptId: 'c1', sessionId: 's1' }], {
      c1: 'TypeScript',
    })
    tryResolveBatches(client, [job({ id: 'j1', conceptId: 'c1', result: 'created' })])
    expect(completions(client)[0].completed[0].title).toBe('TypeScript')
  })

  it('accumulates terminal results across two rounds and resolves on second round', () => {
    registerBatch(
      client,
      'b1',
      [
        { jobId: 'j1', conceptId: 'c1', sessionId: 's1' },
        { jobId: 'j2', conceptId: 'c2', sessionId: 's2' },
      ],
      { c1: 'React', c2: 'Vue' }
    )
    // First round: j1 finishes
    tryResolveBatches(client, [job({ id: 'j1', conceptId: 'c1', result: 'created' })])
    expect(completions(client)).toHaveLength(0)
    // Batch should still exist but with j1 terminal result recorded
    expect(batches(client)[0].terminalResults['j1']).toBeDefined()

    // Second round: j2 finishes — batch should now fully resolve
    tryResolveBatches(client, [job({ id: 'j2', conceptId: 'c2', result: 'updated' })])
    expect(completions(client)).toHaveLength(1)
    expect(batches(client)).toHaveLength(0)
  })

  it('refresh recovery: resolves batch after j1 is removed from job registry (terminalResults persist)', () => {
    registerBatch(
      client,
      'b1',
      [
        { jobId: 'j1', conceptId: 'c1', sessionId: 's1' },
        { jobId: 'j2', conceptId: 'c2', sessionId: 's2' },
      ],
      { c1: 'React', c2: 'Vue' }
    )
    // j1 finishes in round 1; terminalResults updated, batch not yet resolved
    tryResolveBatches(client, [job({ id: 'j1', conceptId: 'c1', result: 'created' })])
    expect(completions(client)).toHaveLength(0)

    // Simulate page refresh: query cache for ['wiki-job', 'j1'] is empty.
    // j2 finishes in round 2 — j1's status must come from terminalResults, not cache.
    tryResolveBatches(client, [job({ id: 'j2', conceptId: 'c2', result: 'updated' })])
    expect(completions(client)).toHaveLength(1)
    expect(completions(client)[0].completed).toHaveLength(2)
  })

  it('does not re-process a batch after it has been resolved', () => {
    registerBatch(client, 'b1', [{ jobId: 'j1', conceptId: 'c1', sessionId: 's1' }], {
      c1: 'React',
    })
    tryResolveBatches(client, [job({ id: 'j1', conceptId: 'c1', result: 'created' })])
    expect(completions(client)).toHaveLength(1)
    // Run again — batch is already removed, should not push again
    tryResolveBatches(client, [job({ id: 'j1', conceptId: 'c1', result: 'created' })])
    expect(completions(client)).toHaveLength(1)
  })
})

describe('restoreBatchRegistry', () => {
  it('merges persisted batches without overwriting in-memory ones', () => {
    const client = makeClient()
    registerBatch(client, 'memory', [{ jobId: 'j-mem', conceptId: 'c1', sessionId: 's1' }], {
      c1: 'React',
    })
    const stored: WikiBatch[] = [
      {
        batchId: 'stored',
        jobs: [{ jobId: 'j-stored', conceptId: 'c2', sessionId: 's2' }],
        conceptNames: { c2: 'Vue' },
        terminalResults: {},
      },
    ]
    restoreBatchRegistry(client, stored)
    const all = batches(client)
    expect(all.map((b) => b.batchId).sort()).toEqual(['memory', 'stored'])
  })

  it('does not duplicate batches already in memory', () => {
    const client = makeClient()
    registerBatch(client, 'b1', [{ jobId: 'j1', conceptId: 'c1', sessionId: 's1' }], {
      c1: 'React',
    })
    const stored: WikiBatch[] = [
      {
        batchId: 'b1',
        jobs: [{ jobId: 'j1', conceptId: 'c1', sessionId: 's1' }],
        conceptNames: { c1: 'React' },
        terminalResults: {},
      },
    ]
    restoreBatchRegistry(client, stored)
    expect(batches(client)).toHaveLength(1)
  })
})
