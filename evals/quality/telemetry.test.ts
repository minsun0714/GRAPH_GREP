import { afterEach, expect, it } from 'vitest'
import { limits, observed, telemetry } from './telemetry'
const initial = { ...limits }
afterEach(() => {
  Object.assign(limits, initial)
  telemetry.calls = []
  telemetry.reservedUsd = 0
  telemetry.reservedTokens = 0
  telemetry.stopped = false
  telemetry.started = Date.now()
})
it('rejects unknown models before the provider is called', async () => {
  let invoked = false
  await expect(
    observed({ model: { modelId: 'unpriced-model' }, prompt: 'test' }, async () => {
      invoked = true
      return { text: 'bad' }
    })
  ).rejects.toThrow('EVAL_BUDGET')
  expect(invoked).toBe(false)
})
it('rejects over-budget requests before spending and keeps failures reserved', async () => {
  limits.usd = 0.000001
  let invoked = false
  await expect(
    observed({ model: { modelId: 'gpt-4o' }, prompt: 'test' }, async () => {
      invoked = true
      return { text: 'bad' }
    })
  ).rejects.toThrow('EVAL_BUDGET')
  expect(invoked).toBe(false)
  limits.usd = 2
  await expect(
    observed({ model: { modelId: 'gpt-4o' }, prompt: 'test' }, async () => {
      throw Object.assign(new Error('quota'), { statusCode: 429 })
    })
  ).rejects.toThrow('quota')
  expect(telemetry.calls).toHaveLength(1)
  expect(telemetry.reservedUsd).toBeGreaterThan(0)
  expect(telemetry.stopped).toBe(true)
})
