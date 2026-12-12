import {expect, type Page, test} from '@playwright/test'

import {clearInventory, withDatabase} from './db'

// Playwright's browser runs in this zone (playwright.config.ts), so "today" matches the app's.
const today = (offset = 0): string => {
  const now = new Date(Date.now() + offset * 86_400_000)
  return new Intl.DateTimeFormat('en-CA', {timeZone: 'America/Los_Angeles'}).format(now)
}

type Seed = {name: string; location: string; dateAdded: string; expirationDate: string | null}

const seed = (items: Seed[]) =>
  withDatabase(async (sql) => {
    for (const item of items) {
      await sql`insert into inventory_items (name, quantity, location, date_added, expiration_date)
        values (${item.name}, 1, ${item.location}, ${item.dateAdded}, ${item.expirationDate})`
    }
  })

const expiringList = (page: Page) => page.getByRole('list', {name: 'Items to use soon'})

const inventoryRow = (page: Page, name: string) =>
  page.getByRole('listitem').filter({hasText: name})

test.beforeEach(async () => {
  await clearInventory()
  await seed([
    {name: 'Old cream', location: 'fridge', dateAdded: today(-10), expirationDate: today(-1)},
    {name: 'Yogurt', location: 'fridge', dateAdded: today(-5), expirationDate: today(2)},
    {name: 'Fresh milk', location: 'fridge', dateAdded: today(), expirationDate: today(10)},
    {name: 'Leftover soup', location: 'fridge', dateAdded: today(-15), expirationDate: null},
    {name: 'Pickles', location: 'fridge', dateAdded: today(-3), expirationDate: null},
    {name: 'Frozen chili', location: 'freezer', dateAdded: today(-30), expirationDate: null},
  ])
})

test('the dashboard lists expired, expiring and long-in-fridge items', async ({page}) => {
  await page.goto('/')
  const list = expiringList(page)
  await expect(list.getByRole('listitem')).toHaveText([
    /Old cream.*Expired yesterday/,
    /Yogurt.*Expires in 2 days/,
    /Leftover soup.*In the fridge 15 days, no expiration date/,
  ])

  await list.getByRole('link', {name: 'Leftover soup'}).click()
  await expect(page.getByRole('heading', {name: 'Edit inventory item'})).toBeVisible()
})

test('the inventory list warns about undated items in the fridge for two weeks', async ({page}) => {
  await page.goto('/inventory')
  await expect(inventoryRow(page, 'Leftover soup')).toContainText(
    'In the fridge 15 days, no expiration date',
  )
  await expect(inventoryRow(page, 'Leftover soup')).toHaveAttribute('data-alert', 'longInFridge')
  await expect(inventoryRow(page, 'Pickles')).toContainText('No expiration date')
  await expect(inventoryRow(page, 'Frozen chili')).toContainText('No expiration date')
})

test('moving an item from the freezer starts its fridge clock that day', async ({page}) => {
  await page.goto('/inventory')
  await page.getByRole('link', {name: 'Edit Frozen chili'}).click()
  await expect(page.getByRole('heading', {name: 'Edit inventory item'})).toBeVisible()
  await page.getByRole('combobox', {name: 'Storage location'}).selectOption('fridge')
  await page.getByRole('button', {name: 'Save changes'}).click()
  await expect(page).toHaveURL('/inventory')

  const chili = inventoryRow(page, 'Frozen chili')
  await expect(chili).toContainText('No expiration date')
  await expect(chili).not.toHaveAttribute('data-alert')

  await page.goto('/')
  await expect(expiringList(page)).not.toContainText('Frozen chili')
})

test('an item out of the freezer for a week gets a warning', async ({page}) => {
  await withDatabase(
    (sql) => sql`insert into inventory_items
      (name, quantity, location, date_added, location_changed_on, previous_location)
      values ('Thawed chicken', 1, 'fridge', ${today(-30)}, ${today(-8)}, 'freezer')`,
  )
  await page.goto('/inventory')
  await expect(inventoryRow(page, 'Thawed chicken')).toContainText(
    'Out of the freezer 8 days, no expiration date',
  )
  await page.goto('/')
  await expect(expiringList(page).getByRole('listitem')).toHaveText([
    /Old cream/,
    /Yogurt/,
    /Leftover soup/,
    /Thawed chicken.*Out of the freezer 8 days/,
  ])
})

test('moving an item out of the fridge clears its warning', async ({page}) => {
  await page.goto('/inventory')
  await page.getByRole('link', {name: 'Edit Leftover soup'}).click()
  await expect(page.getByRole('heading', {name: 'Edit inventory item'})).toBeVisible()
  await page.getByRole('combobox', {name: 'Storage location'}).selectOption('freezer')
  await page.getByRole('button', {name: 'Save changes'}).click()
  await expect(page).toHaveURL('/inventory')

  await page.goto('/')
  await expect(expiringList(page).getByRole('listitem')).toHaveText([/Old cream/, /Yogurt/])
})

test('the dashboard says when nothing needs attention', async ({page}) => {
  await clearInventory()
  await page.goto('/')
  await expect(page.getByRole('main').getByText('Nothing expiring soon.')).toBeVisible()
})
