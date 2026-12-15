import 'server-only'

import {asc, between, eq} from 'drizzle-orm'

import {addDays, type IsoDate, weekStart} from '@/lib/dates'
import type {MealInput} from '@/lib/meals'
import {getDb} from '@/server/db/client'
import {type MealPlanEntry, mealPlanEntries} from '@/server/db/schema'

/** Every meal in the Monday-to-Sunday week containing `day`, by date, then in the order added. */
export const listMealsForWeek = async (day: IsoDate): Promise<MealPlanEntry[]> => {
  const start = weekStart(day)
  return getDb()
    .select()
    .from(mealPlanEntries)
    .where(between(mealPlanEntries.date, start, addDays(start, 6)))
    .orderBy(asc(mealPlanEntries.date), asc(mealPlanEntries.createdAt), asc(mealPlanEntries.id))
}

/**
 * Every meal from `from` to `to` inclusive, by date, then breakfast, lunch, dinner (the enum's
 * order), then in the order added.
 */
export const listMealsBetween = async (from: IsoDate, to: IsoDate): Promise<MealPlanEntry[]> => {
  return getDb()
    .select()
    .from(mealPlanEntries)
    .where(between(mealPlanEntries.date, from, to))
    .orderBy(
      asc(mealPlanEntries.date),
      asc(mealPlanEntries.mealType),
      asc(mealPlanEntries.createdAt),
      asc(mealPlanEntries.id),
    )
}

export const addMeal = async (input: MealInput): Promise<MealPlanEntry> => {
  const [meal] = await getDb().insert(mealPlanEntries).values(input).returning()
  return meal!
}

/** Returns null when the meal no longer exists (for example, deleted in another tab). */
export const updateMeal = async (id: string, input: MealInput): Promise<MealPlanEntry | null> => {
  const [meal] = await getDb()
    .update(mealPlanEntries)
    .set(input)
    .where(eq(mealPlanEntries.id, id))
    .returning()
  return meal ?? null
}

/** Returns false when there was nothing to delete. Deleting twice is not an error. */
export const deleteMeal = async (id: string): Promise<boolean> => {
  const deleted = await getDb()
    .delete(mealPlanEntries)
    .where(eq(mealPlanEntries.id, id))
    .returning({id: mealPlanEntries.id})
  return deleted.length > 0
}
