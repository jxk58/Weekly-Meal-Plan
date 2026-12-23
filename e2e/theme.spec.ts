import {expect, type Page, test} from '@playwright/test'

// The light / dark choice on the Settings page (D-025). The colors are the page background
// tokens from src/app/globals.css: ink-100 in light mode and ink-950 in dark mode.

const LIGHT_BACKGROUND = 'rgb(247, 247, 245)'
const DARK_BACKGROUND = 'rgb(22, 26, 29)'

const background = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor)

test.use({colorScheme: 'light'})

test('switches to dark and back, remembers the choice, and can follow the device again', async ({
  page,
}) => {
  await page.goto('/settings')
  await expect(page.getByRole('radio', {name: 'Match device'})).toBeChecked()
  await expect.poll(() => background(page)).toBe(LIGHT_BACKGROUND)

  await page.getByText('Dark', {exact: true}).click()
  await expect(page.getByRole('radio', {name: 'Dark'})).toBeChecked()
  await expect.poll(() => background(page)).toBe(DARK_BACKGROUND)

  // Kept on other pages and after a reload, from the first paint.
  await page.getByRole('navigation').getByRole('link', {name: 'Meals'}).click()
  await expect(page).toHaveURL(/\/meals/)
  await expect.poll(() => background(page)).toBe(DARK_BACKGROUND)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute(
    'content',
    '#1f2428',
  )

  // Light wins over a dark device.
  await page.emulateMedia({colorScheme: 'dark'})
  await page.goto('/settings')
  await page.getByText('Light', {exact: true}).click()
  await expect.poll(() => background(page)).toBe(LIGHT_BACKGROUND)

  await page.getByText('Match device').click()
  await expect(page.locator('html')).not.toHaveAttribute('data-theme')
  await expect.poll(() => background(page)).toBe(DARK_BACKGROUND)
  await page.reload()
  await expect(page.getByRole('radio', {name: 'Match device'})).toBeChecked()
  await expect.poll(() => background(page)).toBe(DARK_BACKGROUND)
})
