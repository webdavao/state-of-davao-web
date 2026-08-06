import { defineConfig, devices } from '@playwright/test'

import {
  BACKEND_URL,
  FRONTEND_URL,
  PORTS,
  WORK_BACKEND,
  WORK_DATA,
  ensurePocketBase,
  prepareBackend,
} from './lib/backend'

// Prepared here rather than in globalSetup, which Playwright runs *after* the
// webServers: laying down the backend copy at that point deletes the data
// directory out from under a PocketBase that has already started.
// Config is loaded in the main process before workers fork, so the guard keeps
// a worker from wiping the database mid-run.
if (!process.env.SODW_PREPARED) {
  prepareBackend()
  process.env.SODW_PREPARED = '1'
}

/**
 * API and end-to-end suites.
 *
 * Storybook lives in playwright.storybook.config.ts so the common run does not
 * pay to boot it.
 */
export default defineConfig({
  testDir: '.',
  testMatch: /(api|survey|minimal|writein|analytics|resume|serving)\.spec\.ts/,
  // Filling forty questions across six steps is inherently slow; the default
  // 30s cap fails on volume rather than on anything being wrong.
  timeout: 120_000,
  expect: { timeout: 10_000 },
  // These suites share one database and assert on its contents, so they must
  // not interleave.
  workers: 1,
  fullyParallel: false,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: FRONTEND_URL,
    trace: 'retain-on-failure',
    // Sandboxes often ship a browser that does not match the version Playwright
    // would download; point at it rather than fetching another.
    launchOptions: process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {},
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: `${ensurePocketBase()} serve --dir=${WORK_DATA} --hooksDir=${WORK_BACKEND}/pb_hooks --migrationsDir=${WORK_BACKEND}/pb_migrations --automigrate=0 --http=127.0.0.1:${PORTS.backend}`,
      url: `${BACKEND_URL}/api/health`,
      reuseExistingServer: false,
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      command: `npm run dev -- --port ${PORTS.frontend} --strictPort`,
      cwd: '../frontend',
      url: FRONTEND_URL,
      reuseExistingServer: false,
      // vite.config.ts reads this, so the app proxies to the backend this run
      // started rather than to whatever is on the default port.
      env: { VITE_PROXY_TARGET: BACKEND_URL },
      stdout: 'pipe',
      stderr: 'pipe',
    },
  ],
})
