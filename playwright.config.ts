import {defineConfig, devices} from '@playwright/test'

// Like drizzle.config.ts, this runs outside Next, so it reads process.env itself.
// E2E tests write to and clear the database, so they never fall back to DATABASE_URL.
const databaseUrl = process.env.E2E_DATABASE_URL
if (!databaseUrl) {
  throw new Error('Set E2E_DATABASE_URL to a throwaway Postgres database to run e2e tests.')
}

const port = 3100
const ci = Boolean(process.env.CI)

export default defineConfig({
  testDir: './e2e',
  // Tests share one database and clear it, so run them one at a time.
  workers: 1,
  fullyParallel: false,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? [['github'], ['list']] : 'list',
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'off',
    timezoneId: 'America/Los_Angeles',
  },
  projects: [
    {name: 'desktop', use: {...devices['Desktop Chrome']}},
    {name: 'phone', use: {...devices['Pixel 7']}},
  ],
  webServer: {
    // A production server, because the build is what catches Cache Components problems.
    // CI has already built the app in an earlier step.
    command: ci
      ? `npm run start -- --port ${port}`
      : `npm run build && npm run start -- --port ${port}`,
    url: `http://localhost:${port}/api/health`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {DATABASE_URL: databaseUrl, APP_TIME_ZONE: 'UTC', NEXT_TELEMETRY_DISABLED: '1'},
  },
})
