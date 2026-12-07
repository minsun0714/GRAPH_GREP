import nextEnv from '@next/env'
const { loadEnvConfig } = nextEnv
import { spawnSync } from 'node:child_process'
loadEnvConfig(process.env.EVAL_ENV_DIR ?? process.cwd(), true)
if (process.env.EVAL_VERSION && !['1', '2'].includes(process.env.EVAL_VERSION))
  throw new Error('Unsupported evaluator version')
const mode = process.argv[2] ?? 'validate'
if (!['validate', 'fixed', 'live', 'faults'].includes(mode))
  throw new Error(
    'Usage: node scripts/run-quality-eval.mjs validate|fixed|live|faults [case-limit]'
  )
const limit = Number(process.argv[3] ?? 20)
if (!Number.isInteger(limit) || limit < 1 || limit > 20) throw new Error('case-limit must be 1..20')
for (const [name, fallback] of Object.entries({
  EVAL_MAX_CALLS: 100,
  EVAL_MAX_USD: 2,
  EVAL_MAX_TOKENS: 1000000,
  EVAL_MAX_SECONDS: 1200,
})) {
  const value = Number(process.env[name] ?? fallback)
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${name} must be positive`)
}
if (mode !== 'validate') {
  const databaseHost = new URL(process.env.DATABASE_URL ?? '').hostname
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(databaseHost) &&
    process.env.EVAL_ALLOW_REMOTE_DB !== 'true'
  )
    throw new Error(
      'Remote evaluation DB requires explicit EVAL_ALLOW_REMOTE_DB=true; use a dedicated test database'
    )
}
const result = spawnSync('npx', ['vitest', 'run', '--config', 'vitest.quality.config.ts'], {
  stdio: 'inherit',
  env: { ...process.env, EVAL_MODE: mode, EVAL_CASE_LIMIT: String(limit) },
})
process.exit(result.status ?? 1)
