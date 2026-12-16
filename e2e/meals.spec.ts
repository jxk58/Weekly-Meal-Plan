import {expect, type Page, test} from '@playwright/test'

import {clearMeals} from './db'

// A fixed week, so the tests don't depend on today's date. 2030-01-07 is a Monday.
const WEEK = '2030-01-07'
const NEXT_WEEK = '2030-01-14'

const slot = (page: Page, name: string) => page.getByRole('region', {name})

const addMeal = async (page: Page, slotName: string, mealName: string, notes = '') => {
  await page.getByRole('link', {name: `Add ${slotName}`}).click()
  const form = page.getByRole('form', {name: /^Add /})
  await form.getByLabel('Meal name').fill(mealName)
  if (notes) await form.getByLabel('Notes').fill(notes)
  await form.getByRole('button', {name: 'Add meal'}).click()
  await expect(slot(page, slotName).getByText(mealName, {exact: true})).toBeVisible()
}

test.beforeEach(async () => {
  await clearMeals()
})

test('adds a meal to a slot and keeps it after a refresh', async ({page}) => {
  await page.goto(`/meals?week=${WEEK}`)
  const tuesdayDinner = 'Dinner on Tuesday, Jan 8'

  await addMeal(page, tuesdayDinner, 'Chicken tacos', 'Use the salsa in the fridge')
  await expect(page).toHaveURL(`/meals?week=${WEEK}`)

  await page.reload()
  const dinner = slot(page, tuesdayDinner)
  await expect(dinner.getByText('Chicken tacos')).toBeVisible()
  await expect(dinner.getByText('Use the salsa in the fridge')).toBeVisible()
  // It stays in its own slot: the same day's lunch is still empty.
  await expect(slot(page, 'Lunch on Tuesday, Jan 8').getByText('No meal')).toBeVisible()
})

test('lists several meals in one slot in the order added', async ({page}) => {
  await page.goto(`/meals?week=${WEEK}`)
  const mondayLunch = 'Lunch on Monday, Jan 7'

  await addMeal(page, mondayLunch, 'Soup')
  await addMeal(page, mondayLunch, 'Grilled cheese')

  await expect(slot(page, mondayLunch).getByRole('listitem')).toHaveText([/Soup/, /Grilled cheese/])
})

test('edits a meal and moves it to another day and slot', async ({page}) => {
  await page.goto(`/meals?week=${WEEK}`)
  await addMeal(page, 'Dinner on Wednesday, Jan 9', 'Pasta')

  await page.getByRole('link', {name: 'Edit Pasta'}).click()
  const form = page.getByRole('form', {name: 'Edit meal'})
  await form.getByLabel('Meal name').fill('Pasta bake')
  await form.getByLabel('Date').fill('2030-01-11')
  await form.getByLabel('Meal', {exact: true}).selectOption('lunch')
  await form.getByRole('button', {name: 'Save'}).click()

  await expect(slot(page, 'Lunch on Friday, Jan 11').getByText('Pasta bake')).toBeVisible()
  await expect(slot(page, 'Dinner on Wednesday, Jan 9').getByText('No meal')).toBeVisible()

  await page.reload()
  await expect(slot(page, 'Lunch on Friday, Jan 11').getByText('Pasta bake')).toBeVisible()
})

test('deletes a meal', async ({page}) => {
  await page.goto(`/meals?week=${WEEK}`)
  const sundayBreakfast = 'Breakfast on Sunday, Jan 13'
  await addMeal(page, sundayBreakfast, 'Pancakes')
  await addMeal(page, sundayBreakfast, 'Fruit salad')

  await page.getByRole('link', {name: 'Edit Pancakes'}).click()
  // Delete asks first (D-022), and backing out keeps the meal.
  await page.getByRole('link', {name: 'Delete meal'}).click()
  await expect(page.getByText('Delete “Pancakes”? This can’t be undone.')).toBeVisible()
  await page.getByRole('link', {name: 'Keep meal'}).click()
  await expect(page.getByText('This can’t be undone.')).toHaveCount(0)

  await page.getByRole('link', {name: 'Delete meal'}).click()
  await page.getByRole('button', {name: 'Delete Pancakes'}).click()

  const breakfast = slot(page, sundayBreakfast)
  await expect(breakfast.getByText('Pancakes')).toHaveCount(0)
  await expect(breakfast.getByText('Fruit salad')).toBeVisible()
  await expect(page).toHaveURL(`/meals?week=${WEEK}`)

  await page.reload()
  await expect(slot(page, sundayBreakfast).getByText('Pancakes')).toHaveCount(0)
})

test('shows a field error and keeps the input when the meal name is blank', async ({page}) => {
  await page.goto(`/meals?week=${WEEK}`)
  await page.getByRole('link', {name: 'Add Dinner on Monday, Jan 7'}).click()
  const form = page.getByRole('form', {name: 'Add dinner'})
  // Spaces get past the browser's `required` check but not the server's validation.
  await form.getByLabel('Meal name').fill('   ')
  await form.getByLabel('Notes').fill('Something quick')
  await form.getByRole('button', {name: 'Add meal'}).click()

  await expect(form.getByText('Enter a meal name')).toBeVisible()
  await expect(form.getByLabel('Meal name')).toHaveAttribute('aria-invalid', 'true')
  await expect(form.getByLabel('Notes')).toHaveValue('Something quick')

  // Nothing was saved: the slot is empty once the form is closed.
  await page.goto(`/meals?week=${WEEK}`)
  await expect(slot(page, 'Dinner on Monday, Jan 7').getByText('No meal')).toBeVisible()
})

test('keeps saved meals when navigating between weeks', async ({page}) => {
  await page.goto(`/meals?week=${WEEK}`)
  await addMeal(page, 'Dinner on Thursday, Jan 10', 'Curry')

  await page.getByRole('link', {name: 'Next →'}).click()
  await expect(page).toHaveURL(`/meals?week=${NEXT_WEEK}`)
  await expect(page.getByText('Curry')).toHaveCount(0)
  await addMeal(page, 'Dinner on Thursday, Jan 17', 'Stir fry')

  await page.getByRole('link', {name: '← Prev'}).click()
  await expect(page).toHaveURL(`/meals?week=${WEEK}`)
  await expect(slot(page, 'Dinner on Thursday, Jan 10').getByText('Curry')).toBeVisible()
  await expect(page.getByText('Stir fry')).toHaveCount(0)
})

// D-022: the week in one row, and the day being edited widens.
const dayCard = (page: Page, heading: RegExp) =>
  page
    .getByRole('list', {name: 'Days of the week'})
    .locator(':scope > li')
    .filter({has: page.getByRole('heading', {level: 3, name: heading})})

const box = async (page: Page, name: string) => {
  const found = await page.getByRole('heading', {name}).boundingBox()
  if (!found) throw new Error(`${name} is not on screen`)
  return found
}

test('shows the seven days in one row with the meal slots lined up', async ({page}) => {
  await page.goto(`/meals?week=${WEEK}`)
  await addMeal(
    page,
    'Breakfast on Monday, Jan 7',
    'A breakfast with a long name that wraps onto several lines',
  )

  const tops = await page
    .getByRole('list', {name: 'Days of the week'})
    .locator(':scope > li')
    .evaluateAll((items) => items.map((item) => item.getBoundingClientRect().top))
  expect(tops).toHaveLength(7)
  expect(new Set(tops).size).toBe(1)

  // Lunch starts at the same height every day, even below Monday's long breakfast.
  const monday = await box(page, 'Lunch on Monday, Jan 7')
  const sunday = await box(page, 'Lunch on Sunday, Jan 13')
  expect(sunday.y).toBe(monday.y)
})

test('scrolls the week sideways instead of wrapping on a narrow window', async ({page}) => {
  await page.setViewportSize({width: 600, height: 800})
  await page.goto(`/meals?week=${WEEK}`)
  const scroller = page.getByRole('list', {name: 'Days of the week'}).locator('..')
  const {scrollWidth, clientWidth} = await scroller.evaluate((element) => ({
    scrollWidth: element.scrollWidth,
    clientWidth: element.clientWidth,
  }))
  expect(scrollWidth).toBeGreaterThan(clientWidth)
  // The page itself doesn't scroll sideways: only the week row does.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(600)
})

test('marks today on the current week only', async ({page}) => {
  await page.goto('/meals')
  const list = page.getByRole('list', {name: 'Days of the week'})
  await expect(list.getByText('Today', {exact: true})).toHaveCount(1)

  await page.goto(`/meals?week=${WEEK}`)
  await expect(list.getByText('Today', {exact: true})).toHaveCount(0)
})

test('widens the day being edited and opens the form filled in', async ({page}) => {
  await page.goto(`/meals?week=${WEEK}`)
  await addMeal(
    page,
    'Lunch on Tuesday, Jan 8',
    'Cucumber sous vide chicken salad',
    'greek yogurt + capers',
  )
  const before = await dayCard(page, /^Tue/).boundingBox()

  await page.getByRole('link', {name: 'Edit Cucumber sous vide chicken salad'}).click()
  const tuesday = dayCard(page, /^Tue/)
  await expect(tuesday.getByText('Editing lunch')).toBeVisible()
  const form = tuesday.getByRole('form', {name: 'Edit meal'})
  await expect(form.getByLabel('Meal name')).toHaveValue('Cucumber sous vide chicken salad')
  await expect(form.getByLabel('Notes')).toHaveValue('greek yogurt + capers')
  await expect(form.getByLabel('Date')).toHaveValue('2030-01-08')
  await expect(form.getByLabel('Meal', {exact: true})).toHaveValue('lunch')
  // The form sits in the lunch slot, between breakfast and dinner.
  await expect(slot(page, 'Lunch on Tuesday, Jan 8').getByRole('form')).toBeVisible()

  // Wait for the columns to finish animating, then compare widths.
  await expect
    .poll(async () => {
      const open = await tuesday.boundingBox()
      const other = await dayCard(page, /^Wed/).boundingBox()
      return open && other ? open.width / other.width : 0
    })
    .toBeGreaterThan(2)
  expect((await tuesday.boundingBox())!.width).toBeGreaterThan(before!.width)
  await expect(form.getByLabel('Meal name')).toBeFocused()
})

test('Cancel and Escape close the form without saving', async ({page}) => {
  await page.goto(`/meals?week=${WEEK}`)
  await addMeal(page, 'Dinner on Friday, Jan 11', 'Ramen')

  await page.getByRole('link', {name: 'Edit Ramen'}).click()
  await page.getByLabel('Meal name').fill('Udon')
  await page.getByRole('link', {name: 'Cancel'}).click()
  await expect(page).toHaveURL(`/meals?week=${WEEK}`)
  await expect(page.getByText('Editing dinner')).toHaveCount(0)
  await expect(slot(page, 'Dinner on Friday, Jan 11').getByText('Ramen')).toBeVisible()

  await page.getByRole('link', {name: 'Edit Ramen'}).click()
  await expect(page.getByLabel('Meal name')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(`/meals?week=${WEEK}`)
  await expect(page.getByRole('form')).toHaveCount(0)
})

test('Enter saves from the meal name and the day collapses', async ({page}) => {
  await page.goto(`/meals?week=${WEEK}`)
  await addMeal(page, 'Breakfast on Saturday, Jan 12', 'Waffles')

  await page.getByRole('link', {name: 'Edit Waffles'}).click()
  await page.getByLabel('Meal name').fill('Blueberry waffles')
  await page.getByLabel('Meal name').press('Enter')
  await expect(page).toHaveURL(`/meals?week=${WEEK}`)
  await expect(page.getByText('Editing breakfast')).toHaveCount(0)
  await expect(
    slot(page, 'Breakfast on Saturday, Jan 12').getByText('Blueberry waffles'),
  ).toBeVisible()
})

test('warns before unsaved changes are lost', async ({page}) => {
  await page.goto(`/meals?week=${WEEK}`)
  await addMeal(page, 'Dinner on Monday, Jan 7', 'Chili')
  await addMeal(page, 'Dinner on Tuesday, Jan 8', 'Burgers')

  await page.getByRole('link', {name: 'Edit Chili'}).click()
  await page.getByLabel('Meal name').fill('White chili')

  // Saying no keeps the form and what was typed.
  const dialogs: string[] = []
  page.once('dialog', (dialog) => {
    dialogs.push(dialog.message())
    void dialog.dismiss()
  })
  await page.getByRole('link', {name: 'Next →'}).click()
  await expect.poll(() => dialogs).toEqual(['You have unsaved changes. Leave without saving?'])
  await expect(page).toHaveURL(new RegExp(`edit=`))
  await expect(page.getByLabel('Meal name')).toHaveValue('White chili')

  // Switching to another meal asks too; yes discards the change.
  page.once('dialog', (dialog) => void dialog.accept())
  await page.getByRole('link', {name: 'Edit Burgers'}).click()
  await expect(page.getByLabel('Meal name')).toHaveValue('Burgers')
  await expect(
    slot(page, 'Dinner on Monday, Jan 7').getByText('Chili', {exact: true}),
  ).toBeVisible()

  // Nothing typed yet, so leaving doesn't ask (Playwright would dismiss a prompt and stay).
  await page.getByRole('link', {name: 'Next →'}).click()
  await expect(page).toHaveURL(`/meals?week=${NEXT_WEEK}`)
})
