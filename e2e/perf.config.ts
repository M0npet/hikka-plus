import { defineConfig } from '@playwright/test';

// Замір продуктивності — окремо від E2E (`npm run perf`): довгий, а числа порівнюють між собою, а не перевіряють.
export default defineConfig({
  testDir: '.',
  testMatch: '*.bench.ts',
  timeout: 15 * 60_000,
  workers: 1,
  reporter: [['list']],
  outputDir: '../.output/perf-run',
});
