import { defineConfig, devices } from '@playwright/test'

import {
  BACKEND_URL,
  FRONTEND_URL,
  PORTS,
  SERVER_BIN,
  WORK_BACKEND,
  WORK_DATA,
  ensureServerBinary,
  prepareBackend,
} from './lib/backend'

// Not globalSetup, which Playwright runs *after* the webServer: laying down
// the backend copy there deletes the data directory out from under a running
// server. Config loads in the main process before workers fork, so the guard
// keeps workers from wiping the database or rebuilding mid-run.
let serverBin = process.env.SODW_SERVER_BIN
if (!process.env.SODW_PREPARED) {
  prepareBackend()
  serverBin = ensureServerBinary()
  process.env.SODW_PREPARED = '1'
  process.env.SODW_SERVER_BIN = serverBin
}
serverBin ??= SERVER_BIN

// Storybook lives in playwright.storybook.config.ts, so the common run does not
// pay to boot it.
export default defineConfig({
  testDir: '.',
  testMatch: /(api|survey|minimal|writein|analytics|resume|serving)\.spec\.ts/,
  // Filling forty questions is slow; the default 30s cap fails on volume.
  timeout: 120_000,
  expect: { timeout: 10_000 },
  // These suites share one database and assert on its contents.
  workers: 1,
  fullyParallel: false,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: FRONTEND_URL,
    trace: 'retain-on-failure',
    // Sandboxes ship a browser that may not match the version Playwright would
    // download; point at it rather than fetching another.
    launchOptions: process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {},
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `"${serverBin}" serve --dir=${WORK_DATA} --migrations-dir=${WORK_BACKEND}/pb_migrations --schema-dir=${WORK_BACKEND}/schema --origin=${BACKEND_URL} --fallback-to-shell=false --http=127.0.0.1:${PORTS.backend}`,
    url: `${BACKEND_URL}/api/health`,
    reuseExistingServer: false,
    stdout: 'pipe',
    stderr: 'pipe',
  },
})
