// Renders the app icons from the wordmark letter. Run once: npx tsx scripts/icons.ts
import { chromium } from '@playwright/test'

const html = (size: number, scale: number) => `<!doctype html><html><head>
<link href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:opsz,wght@6..96,500&display=block" rel="stylesheet">
<style>html,body{margin:0}div{width:${size}px;height:${size}px;background:#f6efe2;color:#1d1914;display:grid;place-items:center;
font:500 ${Math.round(size * 0.78 * scale)}px/1 'Bodoni Moda',serif;padding-top:${Math.round(size * 0.06 * scale)}px;box-sizing:border-box}</style>
</head><body><div>K</div></body></html>`

const browser = await chromium.launch()
const page = await browser.newPage()
for (const [file, size, scale] of [['icon-192.png', 192, 1], ['icon-512.png', 512, 1], ['icon-maskable-512.png', 512, 0.72], ['apple-touch-icon.png', 180, 0.9]] as const) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(html(size, scale), { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.locator('div').screenshot({ path: `public/${file}` })
}
await browser.close()
