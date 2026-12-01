import { defineConfig, devices } from '@playwright/test'

/** End-to-end tests run against the production build, served locally. */
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:4173/kiraya/',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testIgnore: /ocr|a11y/ },
  ],
  webServer: {
    command: 'npx vite build && npx tsx scripts/prerender.ts && npx vite preview --port 4173 --strictPort --bypass-lock',
    url: 'http://localhost:4173/kiraya/',
    timeout: 180_000,
    reuseExistingServer: !process.env.CI,
  },
})
