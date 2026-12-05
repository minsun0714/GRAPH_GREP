import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './components',
  testMatch: '**/*.spec.ts',
})
