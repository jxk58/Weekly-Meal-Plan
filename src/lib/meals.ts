/** Meal planner validation and grouping (PRD §4.1). Pure, so forms, services and tests share it. */
import {z} from 'zod'

import {type IsoDate, parseIsoDate} from '@/lib/dates'
import {MEAL_TYPES, type MealType} from '@/lib/domain'
import {zonedTimeToEpochMs} from '@/lib/time'

// D-014: generous limits that keep a single slot readable and stop accidental pastes.
export const MEAL_NAME_MAX_LENGTH = 200
export const MEAL_NOTES_MAX_LENGTH = 2000

export const isoDateSchema = z
  .string({error: 'Enter a date'})
  .refine((value) => parseIsoDate(value) !== null, 'Enter a valid date')

export const mealTypeSchema = z.enum(MEAL_TYPES, {error: 'Choose breakfast, lunch or dinner'})

/** The fields a user fills in to add or edit a meal. Blank notes become null. */
export const mealInputSchema = z.object({
  date: isoDateSchema,
  mealType: mealTypeSchema,
  mealName: z
    .string({error: 'Enter a meal name'})
    .trim()
    .min(1, 'Enter a meal name')
    .max(MEAL_NAME_MAX_LENGTH, `Use at most ${MEAL_NAME_MAX_LENGTH} characters`),
  notes: z
    .string()
    .trim()
    .max(MEAL_NOTES_MAX_LENGTH, `Use at most ${MEAL_NOTES_MAX_LENGTH} characters`)
    .optional()
    .transform((value) => (value ? value : null)),
})

export type MealInput = z.infer<typeof mealInputSchema>
export type MealField = keyof MealInput

export const mealIdSchema = z.uuid()

export const slotKey = (date: IsoDate, mealType: MealType): string => `${date}:${mealType}`

/**
 * Group meals by slot (date + meal type), keeping the input order within a slot. The service
 * returns meals in the order they were added (D-007), so each slot lists them that way too.
 */
export const groupBySlot = <T extends {date: IsoDate; mealType: MealType}>(
  meals: readonly T[],
): Map<string, T[]> => {
  const slots = new Map<string, T[]>()
  for (const meal of meals) {
    const key = slotKey(meal.date, meal.mealType)
    const slot = slots.get(key)
    if (slot) slot.push(meal)
    else slots.set(key, [meal])
  }
  return slots
}

/**
 * When each meal of a day is over, as local wall-clock times (D-021). Until then that meal is
 * still "next": at noon, lunch is next, and after 14:30 dinner is.
 */
export const MEAL_END_TIMES: Record<MealType, {hour: number; minute: number}> = {
  breakfast: {hour: 10, minute: 30},
  lunch: {hour: 14, minute: 30},
  dinner: {hour: 21, minute: 0},
}

/** How far ahead the upcoming meals feed looks: today and the next seven days. */
export const UPCOMING_MEAL_DAYS = 8

/** The instant a meal slot is over, in the household's time zone. */
export const mealSlotEndsAt = (date: IsoDate, mealType: MealType, timeZone: string): number => {
  const {hour, minute} = MEAL_END_TIMES[mealType]
  return zonedTimeToEpochMs(date, hour, minute, timeZone)
}

/**
 * The meals whose slot is not over yet at `nowMs`, each with the instant it ends, keeping the
 * input order (by date, then breakfast, lunch, dinner, then the order added).
 */
export const upcomingMeals = <T extends {date: IsoDate; mealType: MealType}>(
  meals: readonly T[],
  nowMs: number,
  timeZone: string,
): (T & {endsAt: number})[] => {
  return meals
    .map((meal) => ({...meal, endsAt: mealSlotEndsAt(meal.date, meal.mealType, timeZone)}))
    .filter((meal) => meal.endsAt > nowMs)
}
