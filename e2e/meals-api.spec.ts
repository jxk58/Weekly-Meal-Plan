import {expect, test} from '@playwright/test'

import {clearMeals} from './db'

test.beforeEach(async () => {
  await clearMeals()
})

const todayIn = (timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())

const addDays = (day: string, days: number) => {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

test('lists planned meals, and only those not over yet with upcoming=true', async ({
  page,
  request,
}) => {
  // Kiritimati is UTC+14 and Pago Pago UTC-11, so "tomorrow" there is always in the future
  // and "yesterday" always in the past, whatever time the test runs.
  const timeZone = 'Pacific/Kiritimati'
  const tomorrow = addDays(todayIn(timeZone), 1)
  const yesterday = addDays(todayIn(timeZone), -1)

  for (const [date, name] of [
    [yesterday, 'Old soup'],
    [tomorrow, 'Chicken tacos'],
  ] as const) {
    await page.goto(`/meals?week=${date}&add=dinner&day=${date}`)
    const form = page.getByRole('form', {name: /^Add /})
    await form.getByLabel('Meal name').fill(name)
    await form.getByRole('button', {name: 'Add meal'}).click()
    await expect(page.getByText(name, {exact: true})).toBeVisible()
  }

  const tz = encodeURIComponent(timeZone)
  const all = await request.get(`/api/meals?from=${yesterday}&days=3&tz=${tz}`)
  expect(all.status()).toBe(200)
  expect((await all.json()).meals.map((m: {mealName: string}) => m.mealName)).toEqual([
    'Old soup',
    'Chicken tacos',
  ])

  const response = await request.get(`/api/meals?from=${yesterday}&days=3&upcoming=true&tz=${tz}`)
  expect(response.status()).toBe(200)
  expect(response.headers()['cache-control']).toContain('no-store')
  const body = await response.json()
  expect(body).toMatchObject({timeZone, from: yesterday, to: addDays(yesterday, 2)})
  expect(body.meals).toEqual([
    expect.objectContaining({date: tomorrow, mealType: 'dinner', mealName: 'Chicken tacos'}),
  ])
  expect(body.meals[0].endsAt).toBeGreaterThan(Date.now())
  expect(body.meals[0].url).toMatch(/\/meals\?week=\d{4}-\d{2}-\d{2}$/)
})

test('falls back to the app time zone for an unknown zone', async ({request}) => {
  const response = await request.get('/api/meals?upcoming=true&tz=Not/AZone')
  expect(response.status()).toBe(200)
  expect(await response.json()).toMatchObject({meals: []})
})

test('rejects an invalid query with the fields at fault', async ({request}) => {
  const response = await request.get('/api/meals?from=2026-02-30&days=99')
  expect(response.status()).toBe(400)
  const body = await response.json()
  expect(Object.keys(body.fields).sort()).toEqual(['days', 'from'])
})
