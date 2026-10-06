import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/online', fullyParallel: false, workers: 1, timeout: 60000,
  expect: { timeout: 10000 }, reporter: 'list', outputDir: 'test-results/online',
  use: { ...devices['Desktop Chrome'], baseURL: 'http://127.0.0.1:8796', viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce', trace: 'retain-on-failure' },
  webServer: { command: 'npx tsx scripts/online-preview.ts', url: 'http://127.0.0.1:8796', reuseExistingServer: false, timeout: 60000 },
});
