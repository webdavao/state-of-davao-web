import { defineConfig, devices } from '@playwright/test'

import { PORTS, STORYBOOK_URL } from './lib/backend'

/** Storybook only — no backend, which is the point of the stories. */
export default defineConfig({
  testDir: '.',
  testMatch: /storybook\.spec\.ts/,
  // The render sweep visits every story in one test, so the default 30s cap
  // fails on volume rather than on anything being wrong.
  timeout: 180_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL: STORYBOOK_URL,
    trace: 'retain-on-failure',
    launchOptions: process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {},
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npm run storybook -- --port ${PORTS.storybook} --ci --no-open`,
    cwd: '../frontend',
    url: `${STORYBOOK_URL}/index.json`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
})
