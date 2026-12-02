import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

// Keep test runs offline-friendly: skip the 23 MB embedding download.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('kiraya.settings.v1')) localStorage.setItem('kiraya.settings.v1', JSON.stringify({ semantic: false }))
  })
})

/** Automated accessibility audit (WCAG 2.1 A and AA) on every page, in both themes. */
const PAGES = ['./', './law', './benchmark', './method', './history']

for (const theme of ['light', 'dark'] as const) {
  for (const path of PAGES) {
    test(`${path} has no serious accessibility violations (${theme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
      expect(serious.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
    })
  }

  test(`report page has no serious accessibility violations (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await page.goto('./')
    await page.getByRole('button', { name: /Mumbai/ }).click()
    await expect(page).toHaveURL(/\/report\//)
    await page.waitForLoadState('networkidle')
    // Entry fades still run with reduced motion; a half-faded frame would be measured as low contrast.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const faded = [...document.querySelectorAll('.stamp, .finding, .finding__body, #main > div')]
          return faded.length > 2 && faded.every((e) => getComputedStyle(e).opacity === '1')
        }),
      )
      .toBe(true)
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
    const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    expect(serious.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
  })
}
