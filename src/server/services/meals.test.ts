// @vitest-environment node
import {drizzle} from 'drizzle-orm/postgres-js'
import {migrate} from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import {afterAll, afterEach, beforeAll, describe, expect, it, vi} from 'vitest'

import type {MealInput} from '@/lib/meals'

vi.mock('server-only', () => ({}))

// DB-backed: runs against a real Postgres when TEST_DATABASE_URL is set (CI sets it).
const testDatabaseUrl = process.env.TEST_DATABASE_URL

type MealsService = typeof import('./meals')

const meal = (overrides: Partial<MealInput> = {}): MealInput => ({
  date: '2026-12-08',
  mealType: 'dinner',
  mealName: 'Tacos',
  notes: null,
  ...overrides,
})

describe.skipIf(!testDatabaseUrl)('meals service', () => {
  let service: MealsService
  let client: ReturnType<typeof postgres>

  beforeAll(async () => {
    client = postgres(testDatabaseUrl!, {max: 1, onnotice: () => {}})
    await migrate(drizzle(client), {migrationsFolder: 'drizzle'})
    vi.stubEnv('DATABASE_URL', testDatabaseUrl)
    vi.resetModules()
    service = await import('./meals')
  })

  afterEach(async () => {
    await client`delete from meal_plan_entries`
  })

  afterAll(async () => {
    vi.unstubAllEnvs()
    await client?.end()
  })

  it('adds a meal to any day and slot, and lists it in that week', async () => {
    const added = await service.addMeal(meal({mealType: 'breakfast', notes: 'with salsa'}))
    expect(added).toMatchObject({
      date: '2026-12-08',
      mealType: 'breakfast',
      mealName: 'Tacos',
      notes: 'with salsa',
    })

    const week = await service.listMealsForWeek('2026-12-10')
    expect(week.map((m) => m.id)).toEqual([added.id])
  })

  it('lists only Monday to Sunday of the week, by date then in the order added', async () => {
    await service.addMeal(meal({date: '2026-12-06', mealName: 'Sunday before'}))
    const sundayDinner = await service.addMeal(meal({date: '2026-12-13', mealName: 'Pizza'}))
    const first = await service.addMeal(meal({date: '2026-12-07', mealName: 'Soup'}))
    const second = await service.addMeal(meal({date: '2026-12-07', mealName: 'Salad'}))
    await service.addMeal(meal({date: '2026-12-14', mealName: 'Monday after'}))

    const week = await service.listMealsForWeek('2026-12-09')
    expect(week.map((m) => m.mealName)).toEqual(['Soup', 'Salad', 'Pizza'])
    expect(week.map((m) => m.id)).toEqual([first.id, second.id, sundayDinner.id])
  })

  it('keeps meals in other weeks when listing a week', async () => {
    await service.addMeal(meal({date: '2026-12-08'}))
    await service.addMeal(meal({date: '2026-12-15', mealName: 'Next week'}))

    expect(await service.listMealsForWeek('2026-12-08')).toHaveLength(1)
    const next = await service.listMealsForWeek('2026-12-15')
    expect(next.map((m) => m.mealName)).toEqual(['Next week'])
  })

  it('edits a meal, including moving it to another day and slot', async () => {
    const added = await service.addMeal(meal())
    const updated = await service.updateMeal(
      added.id,
      meal({date: '2026-12-16', mealType: 'lunch', mealName: 'Leftover tacos', notes: 'reheat'}),
    )
    expect(updated).toMatchObject({
      id: added.id,
      date: '2026-12-16',
      mealType: 'lunch',
      mealName: 'Leftover tacos',
      notes: 'reheat',
    })
    expect(updated!.updatedAt.getTime()).toBeGreaterThanOrEqual(added.updatedAt.getTime())
    expect(await service.listMealsForWeek('2026-12-08')).toEqual([])
  })

  it('returns null when editing a meal that no longer exists', async () => {
    const added = await service.addMeal(meal())
    await service.deleteMeal(added.id)
    await expect(service.updateMeal(added.id, meal())).resolves.toBeNull()
  })

  it('deletes a meal, and deleting it again is not an error', async () => {
    const added = await service.addMeal(meal())
    const kept = await service.addMeal(meal({mealName: 'Rice'}))

    await expect(service.deleteMeal(added.id)).resolves.toBe(true)
    await expect(service.deleteMeal(added.id)).resolves.toBe(false)

    const week = await service.listMealsForWeek('2026-12-08')
    expect(week.map((m) => m.id)).toEqual([kept.id])
  })

  it('lists meals between two dates by date, then breakfast, lunch, dinner, then order added', async () => {
    await service.addMeal(meal({date: '2026-12-13', mealName: 'Before'}))
    const dinner = await service.addMeal(meal({date: '2026-12-14', mealName: 'Tacos'}))
    const breakfast = await service.addMeal(meal({date: '2026-12-14', mealType: 'breakfast'}))
    const secondDinner = await service.addMeal(meal({date: '2026-12-14', mealName: 'Salad'}))
    const lastDay = await service.addMeal(meal({date: '2026-12-21', mealType: 'lunch'}))
    await service.addMeal(meal({date: '2026-12-22', mealName: 'After'}))

    const meals = await service.listMealsBetween('2026-12-14', '2026-12-21')
    expect(meals.map((m) => m.id)).toEqual([breakfast.id, dinner.id, secondDinner.id, lastDay.id])
  })
})
