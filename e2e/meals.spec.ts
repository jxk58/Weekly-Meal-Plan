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
