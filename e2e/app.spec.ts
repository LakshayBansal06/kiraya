import { expect, test, type Page } from '@playwright/test'

// Keep test runs offline-friendly: skip the 23 MB embedding download.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('kiraya.settings.v1')) localStorage.setItem('kiraya.settings.v1', JSON.stringify({ semantic: false }))
  })
})

/** Fail the test on any uncaught error or console error. */
function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  return errors
}

test('home page shows the product and its primary action', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto('./')
  await expect(page.getByRole('heading', { level: 1, name: /Read the rent agreement/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Check your agreement' }).first()).toBeVisible()
  await expect(page.getByText('Leave and licence agreement')).toBeVisible()
  expect(errors).toEqual([])
})

test('a sample produces a report with verdict, findings and citations', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto('./')
  await page.getByRole('button', { name: /New Delhi/ }).click()
  await expect(page).toHaveURL(/\/report\//)
  await expect(page.getByRole('heading', { level: 1, name: /Lajpat Nagar/ })).toBeVisible()
  await expect(page.getByText('Fix first').first()).toBeVisible()
  await expect(page.getByText(/Detected from “(New )?Delhi”/)).toBeVisible()

  const isMobile = (page.viewportSize()?.width ?? 1000) < 700
  if (!isMobile) {
    // Clicking a highlight in the agreement opens its finding.
    await page.getByRole('button', { name: /waives all rights: You give up the right to go to court/ }).click()
    await expect(page.getByRole('button', { name: /You give up the right to go to court/, expanded: true })).toBeVisible()
    // A citation opens the provision with its source.
    await page.getByRole('button', { name: 'Contract Act s. 28' }).first().click()
    const drawer = page.getByRole('dialog')
    await expect(drawer.getByRole('heading', { name: /cannot be barred from going to court/ })).toBeVisible()
    await expect(drawer.getByRole('link', { name: /Read the source/ })).toHaveAttribute('href', /indiankanoon\.org\/doc\/1224074/)
    await page.keyboard.press('Escape')
    await expect(drawer).toBeHidden()
  }
  expect(errors).toEqual([])
})

test('pasted text is checked and the state is detected', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Paste text' }).first().click()
  const text = [
    'RENT AGREEMENT made at Bengaluru, Karnataka.',
    '1. The tenancy shall be for a period of 11 months.',
    '2. The Tenant shall pay a monthly rent of Rs. 30,000 on or before the 5th of every month.',
    '3. The security deposit of Rs. 3,00,000 is non-refundable.',
    '4. The Owner may enter the premises at any time without notice.',
  ].join('\n')
  await page.getByLabel('Agreement text').fill(text)
  await page.getByRole('button', { name: 'Check this text' }).click()
  await expect(page).toHaveURL(/\/report\//)
  await expect(page.getByText('Detected from “Bengaluru”').or(page.getByText('Detected from “Karnataka”'))).toBeVisible()
  await expect(page.getByText('Deposit is not refundable').first()).toBeVisible()
})

test('instant answers cite provisions', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /Mumbai/ }).click()
  await expect(page).toHaveURL(/\/report\//)
  const isMobile = (page.viewportSize()?.width ?? 1000) < 700
  if (isMobile) await page.getByRole('radio', { name: 'Ask' }).click()
  else await page.getByRole('tab', { name: 'Ask about it' }).click()
  await page.getByRole('radio', { name: 'Instant' }).click()
  await page.getByRole('button', { name: 'Which changes matter most before I sign?' }).click()
  const answer = page.locator('.turn--assistant').first()
  await expect(answer).toContainText('need fixing before you sign')
  await expect(answer.locator('.cite').first()).toBeVisible()
})

test('command palette searches the law', async ({ page }) => {
  await page.goto('./')
  await page.keyboard.press('Control+k')
  await page.getByRole('combobox').fill('cut off electricity')
  await expect(page.getByRole('option', { name: /water|power|essential/i }).first()).toBeVisible()
  await page.keyboard.press('Escape')
})

test('law library search is filtered to the chosen state', async ({ page }) => {
  await page.goto('./law?q=landlord%20cut%20off%20water&state=DL')
  const results = page.getByRole('region', { name: 'Search results' })
  await expect(results.getByText('Most relevant in Delhi')).toBeVisible()
  await expect(results.getByText(/MRC Act/)).toHaveCount(0)
})

test('benchmark page renders the measured results', async ({ page }) => {
  await page.goto('./benchmark')
  await expect(page.getByRole('heading', { name: 'The benchmark.' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Rules, a learned classifier, or both' })).toBeVisible()
  await expect(page.getByRole('row', { name: /Hybrid, rank-fused/ }).first()).toBeVisible()
})

test('contributing a report shows anonymised clauses and needs consent', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /New Delhi/ }).click()
  await expect(page).toHaveURL(/\/report\//)
  await page.getByRole('button', { name: 'Contribute to the benchmark' }).click()
  const sheet = page.getByRole('dialog', { name: 'Contribute to the benchmark' })
  await expect(sheet).toBeVisible()
  await expect(sheet).not.toContainText('Vikram')
  await expect(sheet).not.toContainText('Lajpat Nagar II')
  await expect(sheet).toContainText('Rs')
  const download = sheet.getByRole('button', { name: /Download \.jsonl/ })
  await expect(download).toBeDisabled()
  await sheet.getByLabel(/identify no one/).check()
  await expect(download).toBeEnabled()
  const file = page.waitForEvent('download')
  await download.click()
  expect((await file).suggestedFilename()).toMatch(/^kiraya-real-dl-\d+-clauses\.jsonl$/)
})

test('Hindi switches the interface and the report, and is remembered', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto('./')
  await page.getByRole('button', { name: 'हिंदी में देखें' }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi-IN')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/[ऀ-ॿ]/)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi-IN')
  await page.goto('./law')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/[ऀ-ॿ]/)
  await page.getByRole('button', { name: 'Switch to English' }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-IN')
  expect(errors).toEqual([])
})

test('clean URLs: deep links, legacy hash links and report reloads all work', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto('./law?q=deposit')
  await expect(page).toHaveURL(/\/kiraya\/law\?q=deposit/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  await page.goto('./#/method')
  await expect(page).toHaveURL(/\/kiraya\/method$/)
  await expect(page.getByRole('heading', { level: 1, name: /How Kiraya reads/ })).toBeVisible()

  await page.goto('./')
  await page.getByRole('button', { name: /New Delhi/ }).click()
  await expect(page).toHaveURL(/\/report\//)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: /Lajpat Nagar/ })).toBeVisible()
  expect(errors).toEqual([])
})

test('installable, and opens offline after the first visit', async ({ page, context }) => {
  await page.goto('./')
  const manifest = await page.request.get('./manifest.webmanifest')
  expect((await manifest.json()).icons.length).toBeGreaterThan(1)
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await context.setOffline(true)
  await page.goto('./law')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.getByRole('link', { name: 'Kiraya', exact: false }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: /Read the rent agreement/ })).toBeVisible()
  await context.setOffline(false)
})
