import type { QualityCase } from './schema'
export const telemetry = {
  caseId: '',
  stage: '',
  fault: undefined as QualityCase['fault'],
  injected: false,
  fixture: undefined as QualityCase | undefined,
  assistantId: '',
  calls: [] as Array<Record<string, unknown>>,
  started: Date.now(),
  reservedUsd: 0,
  reservedTokens: 0,
  stopped: false,
}
const prices: Record<string, [number, number]> = { 'gpt-4o': [2.5, 10], 'gpt-4o-mini': [0.15, 0.6] }
export const limits = {
  calls: Number(process.env.EVAL_MAX_CALLS ?? 100),
  usd: Number(process.env.EVAL_MAX_USD ?? 2),
  tokens: Number(process.env.EVAL_MAX_TOKENS ?? 1000000),
  seconds: Number(process.env.EVAL_MAX_SECONDS ?? 1200),
  outputTokens: 2400,
  inputBytes: 50000,
  timeoutMs: 60000,
}
export const overrides = () => ({
  maxRetries: 0,
  maxOutputTokens: limits.outputTokens,
  abortSignal: AbortSignal.timeout(limits.timeoutMs),
})
export async function observed<
  T extends {
    usage?: { inputTokens?: number; outputTokens?: number }
    object?: unknown
    text?: string
  },
>(
  options: {
    model?: unknown
    system?: unknown
    prompt?: unknown
    messages?: unknown
    schema?: unknown
  },
  call: () => Promise<T>
): Promise<T> {
  const model = (options.model as { modelId?: string })?.modelId ?? ''
  const rate = prices[model]
  const bytes =
    Buffer.byteLength(
      JSON.stringify({
        system: options.system,
        prompt: options.prompt,
        messages: options.messages,
        schema: options.schema,
      })
    ) + 4096
  const reserve = rate ? (bytes * rate[0] + limits.outputTokens * rate[1]) / 1e6 : Infinity
  if (
    !rate ||
    process.env.AI_PROVIDER !== 'openai' ||
    telemetry.calls.length >= limits.calls ||
    bytes > limits.inputBytes ||
    telemetry.reservedUsd + reserve > limits.usd ||
    telemetry.reservedTokens + bytes + limits.outputTokens > limits.tokens ||
    Date.now() - telemetry.started > limits.seconds * 1000
  ) {
    telemetry.stopped = true
    throw new Error('EVAL_BUDGET_OR_MODEL_LIMIT')
  }
  telemetry.reservedUsd += reserve
  telemetry.reservedTokens += bytes + limits.outputTokens
  const record: Record<string, unknown> = {
    caseId: telemetry.caseId,
    stage: telemetry.stage,
    model,
    startedAt: new Date().toISOString(),
    reservedUsd: reserve,
    input: { system: options.system, prompt: options.prompt, messages: options.messages },
  }
  telemetry.calls.push(record)
  const start = Date.now()
  try {
    const result = await call()
    record.usage = result.usage
    record.output = result.object ?? result.text
    record.estimatedUsd =
      ((result.usage?.inputTokens ?? 0) * rate[0] + (result.usage?.outputTokens ?? 0) * rate[1]) /
      1e6
    record.status = 'completed'
    return result
  } catch (error) {
    record.status = 'failed'
    record.error = {
      name: error instanceof Error ? error.name : 'unknown',
      statusCode: (error as { statusCode?: number })?.statusCode,
    }
    // Do not spend the whole dataset on an invalid provider credential, exhausted account or unavailable model.
    if (
      [401, 403, 404, 429].includes(
        Number(record.error && (record.error as { statusCode?: number }).statusCode)
      )
    )
      telemetry.stopped = true
    throw error
  } finally {
    record.elapsedMs = Date.now() - start
  }
}
