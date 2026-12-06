import { z } from 'zod'
import type { QueryClient } from '@tanstack/react-query'
import type { WikiJob } from './contracts'

// ─── Public contract ────────────────────────────────────────────────────────

export type WikiCompletion = {
  id: string
  completed: { conceptId: string; title: string }[]
  failedCount: number
}

/** React Query key Codex UI reads and useWikiCompletionNotifications consumes. */
export const WIKI_COMPLETIONS_KEY = ['wiki-completions'] as const

// ─── Internal batch registry ────────────────────────────────────────────────

const wikiBatchJobSchema = z.object({
  jobId: z.string(),
  conceptId: z.string(),
  sessionId: z.string(),
})

export const wikiBatchSchema = z.object({
  batchId: z.string(),
  jobs: z.array(wikiBatchJobSchema),
  /** Names captured at registration — avoids relying on volatile query cache. */
  conceptNames: z.record(z.string(), z.string()),
  /**
   * Terminal results accumulated as individual jobs finish.  Persisted so that
   * after a page refresh the monitor can still resolve a partially-completed batch
   * without the already-removed job entries being present in the query cache.
   *
   * Key: jobId.  Written when a job reaches 'completed' or 'failed'.
   */
  terminalResults: z.record(
    z.string(),
    z.object({
      status: z.enum(['completed', 'failed']),
      result: z.enum(['created', 'updated', 'unchanged']).nullable(),
    })
  ),
})
export type WikiBatch = z.infer<typeof wikiBatchSchema>
export const wikiBatchArraySchema = wikiBatchSchema.array()

/** sessionStorage key — matches job registry lifecycle (same-tab persistence). */
export function batchRegistryStorageKey(userId: string) {
  return `graphgrep:wiki-batches:${userId}`
}

const BATCH_REGISTRY_KEY = ['wiki-batch-registry'] as const

export type BatchJobEntry = { jobId: string; conceptId: string; sessionId: string }

/**
 * Register a batch of jobs so the monitor can fire a single WikiCompletion
 * when all of them reach a terminal state.
 *
 * @param jobs         Array of job entries with their associated concept info.
 * @param conceptNames Map from conceptId → human-readable name captured at
 *                     call site (wiki title or concept.name).
 */
export function registerBatch(
  client: QueryClient,
  batchId: string,
  jobs: BatchJobEntry[],
  conceptNames: Record<string, string>
): void {
  if (!jobs.length) return
  client.setQueryData<WikiBatch[]>(BATCH_REGISTRY_KEY, (current = []) => {
    // Skip jobs already tracked in another batch (server dedup can return the same jobId).
    const tracked = new Set(current.flatMap((b) => b.jobs.map((j) => j.jobId)))
    const newJobs = jobs.filter((j) => !tracked.has(j.jobId))
    if (!newJobs.length) return current
    return [
      ...current.filter((b) => b.batchId !== batchId),
      { batchId, jobs: newJobs, conceptNames, terminalResults: {} },
    ]
  })
}

/** Merge persisted batches into the in-memory registry (called on mount). */
export function restoreBatchRegistry(client: QueryClient, stored: WikiBatch[]): void {
  if (!stored.length) return
  client.setQueryData<WikiBatch[]>(BATCH_REGISTRY_KEY, (current = []) => {
    const merged = new Map([...stored, ...current].map((b) => [b.batchId, b]))
    return [...merged.values()]
  })
}

/**
 * Subscribe to batch registry changes and persist to sessionStorage.
 * Returns an unsubscribe function.
 */
export function persistBatchRegistry(
  client: QueryClient,
  storageKey: string,
  write: (key: string, value: unknown) => void
): () => void {
  return client.getQueryCache().subscribe((event) => {
    if (event.query.queryKey[0] === 'wiki-batch-registry') write(storageKey, event.query.state.data)
  })
}

// ─── Batch resolution ───────────────────────────────────────────────────────

/**
 * Check every registered batch:
 * - Accumulate terminal results for newly-finished jobs into the batch so
 *   they survive a page refresh even after their job is removed from the
 *   polling registry.
 * - When ALL jobs in a batch are accounted for, push one WikiCompletion to
 *   the queue and remove the batch.  Batches where every job is 'unchanged'
 *   are silently discarded (no queue entry).
 *
 * Call this BEFORE invalidating wiki queries so cache-based fallbacks still
 * work for jobs the monitor is resolving in the same tick.
 */
export function tryResolveBatches(client: QueryClient, finishedJobs: WikiJob[]): void {
  const batches = client.getQueryData<WikiBatch[]>(BATCH_REGISTRY_KEY) ?? []
  if (!batches.length) return

  const finishedById = new Map(finishedJobs.map((j) => [j.id, j]))
  const nextBatches: WikiBatch[] = []

  for (const batch of batches) {
    // Accumulate any new terminal results.
    let updated = false
    const terminalResults = { ...batch.terminalResults }
    for (const entry of batch.jobs) {
      if (terminalResults[entry.jobId]) continue
      const job =
        finishedById.get(entry.jobId) ??
        client.getQueryData<WikiJob>(['wiki-job', entry.jobId]) ??
        null
      if (job && (job.status === 'completed' || job.status === 'failed')) {
        terminalResults[entry.jobId] = { status: job.status, result: job.result }
        updated = true
      }
    }

    const allTerminal = batch.jobs.every((e) => !!terminalResults[e.jobId])
    if (!allTerminal) {
      nextBatches.push(updated ? { ...batch, terminalResults } : batch)
      continue
    }

    // All terminal — push WikiCompletion if anything noteworthy happened.
    const completed = batch.jobs
      .filter(
        (e) =>
          terminalResults[e.jobId]?.status === 'completed' &&
          terminalResults[e.jobId]?.result !== 'unchanged'
      )
      .map((e) => ({
        conceptId: e.conceptId,
        title: batch.conceptNames[e.conceptId] ?? '해당 개념',
      }))
    const failedCount = batch.jobs.filter(
      (e) => terminalResults[e.jobId]?.status === 'failed'
    ).length

    if (completed.length > 0 || failedCount > 0) {
      client.setQueryData<WikiCompletion[]>(WIKI_COMPLETIONS_KEY, (current = []) => [
        ...current,
        { id: batch.batchId, completed, failedCount },
      ])
    }
    // Batch is done — do not add to nextBatches.
  }

  client.setQueryData<WikiBatch[]>(BATCH_REGISTRY_KEY, () => nextBatches)
}
