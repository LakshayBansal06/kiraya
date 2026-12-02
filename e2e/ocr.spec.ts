import { expect, test } from '@playwright/test'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Keep test runs offline-friendly: skip the 23 MB embedding download.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('kiraya.settings.v1')) localStorage.setItem('kiraya.settings.v1', JSON.stringify({ semantic: false }))
  })
})

/**
 * Real-file uploads: a text-layer PDF and a photographed (rasterised) page that needs OCR.
 * Both files are generated here from the same agreement text, so no fixtures are committed.
 */
const AGREEMENT = [
  'LEAVE AND LICENCE AGREEMENT',
  'This agreement is made at Mumbai, Maharashtra between the Licensor and the Licensee.',
  '1. The licence is granted for a period of 11 months.',
  '2. The Licensee shall pay a monthly licence fee of Rs. 40,000.',
  '3. The Licensee has paid a refundable security deposit of Rs. 2,40,000.',
  '4. If the licence fee is unpaid, the Licensor may disconnect the electricity and water supply.',
  '5. The Licensee shall not sub-let the premises.',
]

const html = `<html><body style="font: 20px/1.6 Georgia, serif; padding: 48px; width: 900px; background: white; color: black">${AGREEMENT.map((l) => `<p>${l}</p>`).join('')}</body></html>`

test('a text PDF is read and checked', async ({ page, browser }) => {
  const dir = mkdtempSync(join(tmpdir(), 'kiraya-'))
  const maker = await browser.newPage()
  await maker.setContent(html)
  const pdf = join(dir, 'leave-and-licence.pdf')
  writeFileSync(pdf, await maker.pdf({ format: 'A4' }))
  await maker.close()

  await page.goto('./')
  await page.locator('input[type=file]').setInputFiles(pdf)
  await expect(page).toHaveURL(/\/report\//, { timeout: 30_000 })
  await expect(page.getByText('Landlord may cut water or electricity').first()).toBeVisible()
  await expect(page.getByText('No registration, though Maharashtra requires it').first()).toBeVisible()
})

test('a text PDF is read offline, on a device that has never opened one', async ({ page, context, browser }) => {
  const dir = mkdtempSync(join(tmpdir(), 'kiraya-'))
  const maker = await browser.newPage()
  await maker.setContent(html)
  const pdf = join(dir, 'offline.pdf')
  writeFileSync(pdf, await maker.pdf({ format: 'A4' }))
  await maker.close()

  await page.goto('./')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  await page.reload()
  await context.setOffline(true)
  await page.reload()
  await page.locator('input[type=file]').setInputFiles(pdf)
  await expect(page).toHaveURL(/\/report\//, { timeout: 30_000 })
  await expect(page.getByText('Landlord may cut water or electricity').first()).toBeVisible()
})

test('a photo of an agreement is read with OCR', async ({ page, browser }) => {
  test.setTimeout(120_000)
  const dir = mkdtempSync(join(tmpdir(), 'kiraya-'))
  const maker = await browser.newPage({ viewport: { width: 1000, height: 640 } })
  await maker.setContent(html)
  const png = join(dir, 'agreement-photo.png')
  writeFileSync(png, await maker.screenshot({ fullPage: true }))
  await maker.close()

  await page.goto('./')
  await page.locator('input[type=file]').setInputFiles(png)
  await expect(page).toHaveURL(/\/report\//, { timeout: 100_000 })
  await expect(page.getByText(/Landlord may cut water or electricity/).first()).toBeVisible()
})
