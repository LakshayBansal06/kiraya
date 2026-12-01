/**
 * Pre-render the public pages into static HTML after `vite build`, so search engines and
 * link previews see real content and every page answers with HTTP 200 on GitHub Pages.
 * Reports stay client-only: they exist only in the reader's browser.
 *
 *   npx vite build && npx tsx scripts/prerender.ts
 */
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'

const ROUTES = ['/', '/law', '/benchmark', '/method', '/history']
const PORT = 4174
const BASE = `http://localhost:${PORT}/kiraya`

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { shell: true, stdio: 'ignore' })
const ready = async () => {
  for (let i = 0; i < 60; i += 1) {
    try {
      if ((await fetch(`${BASE}/`)).ok) return
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error('preview server did not start')
}

try {
  await ready()
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ reducedMotion: 'reduce' })
  await ctx.addInitScript(() => localStorage.setItem('kiraya.settings.v1', JSON.stringify({ semantic: false })))
  for (const route of ROUTES) {
    const page = await ctx.newPage()
    await page.goto(`${BASE}${route}`)
    await page.waitForSelector('main h1')
    await page.waitForTimeout(300)
    const html = await page.evaluate(() => {
      const root = document.documentElement
      root.removeAttribute('data-theme')
      root.removeAttribute('data-motion')
      root.classList.remove('is-locked')
      // Content revealed on scroll starts hidden; pre-rendered HTML shows it.
      document.querySelectorAll<HTMLElement>('[style*="opacity"]').forEach((el) => {
        el.style.opacity = ''
        el.style.transform = ''
      })
      return '<!doctype html>\n' + root.outerHTML
    })
    const file = join('dist', route === '/' ? 'index.html' : `${route.slice(1)}/index.html`)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, html)
    console.log(`pre-rendered ${route} -> ${file}`)
    await page.close()
  }
  await browser.close()
} finally {
  // Wait until the preview server has really exited: the next command may start its own.
  if (process.platform === 'win32' && server.pid) spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' })
  else server.kill()
}
