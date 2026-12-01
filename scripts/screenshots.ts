/**
 * Renders the social preview image (public/og.png, 1200x630) and the README screenshots
 * (docs/*.png) from the real app. Run against a local preview:
 *   npx vite build && npx vite preview --port 4173 & npx tsx scripts/screenshots.ts
 */
import { chromium, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const BASE = process.env.BASE_URL ?? 'http://localhost:4173/kiraya/'
mkdirSync('docs', { recursive: true })

const browser = await chromium.launch()

async function open(width: number, height: number, scheme: 'light' | 'dark' = 'light', scale = 2): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, colorScheme: scheme, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.addInitScript(() => localStorage.setItem('kiraya.settings.v1', JSON.stringify({ semantic: false })))
  return page
}

async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(600)
}

// Social card: the hero, cropped to 1200x630.
{
  const page = await open(1200, 630, 'light', 1)
  await page.goto(BASE)
  await settle(page)
  await page.addStyleTag({ content: '.masthead{display:none} .hero{padding-top:28px} .hero__grid{min-height:0} .assurances{display:none}' })
  await settle(page)
  await page.screenshot({ path: 'public/og.png', clip: { x: 0, y: 0, width: 1200, height: 630 } })
  await page.close()
}

// README: home (light), report (light), report (dark), phone.
{
  const page = await open(1440, 900)
  await page.goto(BASE)
  await settle(page)
  await page.screenshot({ path: 'docs/home.png' })
  await page.getByRole('button', { name: /New Delhi/ }).click()
  await page.waitForURL(/\/report\//)
  await settle(page)
  await page.screenshot({ path: 'docs/report.png' })
  await page.getByRole('button', { name: 'Contract Act s. 28' }).first().click().catch(() => {})
  await page.waitForTimeout(500)
  await page.screenshot({ path: 'docs/citation.png' })
  await page.close()
}
{
  const page = await open(1440, 900, 'dark')
  await page.goto(BASE)
  await page.getByRole('button', { name: /Mumbai/ }).click()
  await page.waitForURL(/\/report\//)
  await settle(page)
  await page.screenshot({ path: 'docs/report-dark.png' })
  await page.close()
}
{
  const page = await open(390, 844, 'light', 3)
  await page.goto(BASE)
  await settle(page)
  await page.screenshot({ path: 'docs/phone.png' })
  await page.close()
}

await browser.close()
console.log('wrote public/og.png and docs/*.png')
