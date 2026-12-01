import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests run the production build under the GitHub Pages sub-path
 * against the LOCAL Supabase stack (`npm run db:start`, data from seed.sql).
 * They use the locally installed Google Chrome, so no browser download is needed.
 */
const BASE_PATH = '/NDHU-math-family/'
const PORT = 4173

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}${BASE_PATH}`,
    channel: 'chrome',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
    { name: 'mobile', use: { ...devices['Pixel 7'], channel: 'chrome' } },
    { name: 'tablet', use: { ...devices['Galaxy Tab S9'], channel: 'chrome' } },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}${BASE_PATH}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
