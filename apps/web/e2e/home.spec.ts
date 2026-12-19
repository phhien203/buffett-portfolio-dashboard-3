import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/holdings', (route) =>
    route.fulfill({
      json: {
        date: '2025-12-31',
        filed: '2026-02-14',
        filingUrl: 'https://www.sec.gov/',
        companies: [{ issuer: 'APPLE INC', value: 1000 }],
      },
    }),
  )
})

test('visitor explores a reported company position', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.getByLabel('Select a sector or company').selectOption('Apple')
  await expect(page.locator('[aria-live="polite"]')).toContainText(
    'Information technology',
  )
})

test('home page has no detectable accessibility violations', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  const { violations } = await new AxeBuilder({ page }).analyze()

  expect(violations).toEqual([])
})
