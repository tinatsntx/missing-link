import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against the BUILT single file (dist/index.html),
 * served by `vite preview`, plus one suite that opens it via file://.
 * Run `npm run build` first.
 *
 * Chromium: @playwright/test is pinned to 1.56.1 to match the Chromium 1194
 * build preinstalled in the cloud container (PLAYWRIGHT_BROWSERS_PATH).
 * On a fresh machine run `npx playwright install chromium` once.
 */
const PORT = 4186;

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 7_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 } },
    },
  ],
  webServer: {
    command: `npm run preview -- --outDir artifacts/offline --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
