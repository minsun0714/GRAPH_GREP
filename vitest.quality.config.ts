import { defineConfig } from 'vitest/config'
import path from 'node:path'
export default defineConfig({
  test: {
    environment: 'node',
    include: [
      process.env.EVAL_VERSION === '2'
        ? 'evals/quality/v2/pipeline.eval.ts'
        : 'evals/quality/pipeline.eval.ts',
    ],
    testTimeout: 1500000,
    fileParallelism: false,
  },
  resolve: { alias: { '@': path.resolve(__dirname, '.') } },
})
