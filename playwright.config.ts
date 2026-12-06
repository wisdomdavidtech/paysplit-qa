import { defineConfig, devices } from '@playwright/test';
import { config } from './src/config';

/**
 * Two kinds of tests, one runner:
 *  - "api": business rules, security and money invariants against the REST API (the bulk).
 *  - "ui":  thin browser smoke tests for the web and admin apps ("ui-setup" builds their data once).
 *
 * The rate-limit test lives in "api" with no special ordering: the API client waits out
 * throttling (429), so tripping the login limiter only slows other tests down, never fails them.
 * (An earlier version ran it in a separate project that depended on "api" and "ui". That was a
 * mistake: Playwright skips a dependent project when its dependencies have ANY failure, and runs
 * dependencies unfiltered, which broke both the full run and the --grep scripts.)
 *
 * retries = 0 on purpose: retries hide flakiness. Transient infrastructure errors are
 * handled precisely at the HTTP layer (see src/api.ts).
 */
export default defineConfig({
  testDir: './tests',
  // A test may create and fully KYC-verify users through email while the shared environment
  // throttles sensitive endpoints to ~10 requests/min per IP, so setup alone can take minutes.
  timeout: 600_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  // The shared environment rate-limits signups (5/min/IP); 2 workers keep us polite to a shared server.
  workers: process.env.WORKERS ? Number(process.env.WORKERS) : 2,
  retries: 0,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ['json', { outputFile: 'test-results/results.json' }],
  ],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'api', testDir: './tests/api' },
    // Builds the UI test user once; see tests/ui/ui-data.ts for why this is not a beforeAll.
    { name: 'ui-setup', testDir: './tests/ui', testMatch: /\.setup\.ts$/ },
    {
      name: 'ui',
      testDir: './tests/ui',
      dependencies: ['ui-setup'],
      use: { ...devices['Desktop Chrome'], baseURL: config.webBaseUrl },
    },
  ],
});
