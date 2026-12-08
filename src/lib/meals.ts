/** Meal planner validation and grouping (PRD §4.1). Pure, so forms, services and tests share it. */
import {z} from 'zod'

import {type IsoDate, parseIsoDate} from '@/lib/dates'
import {MEAL_TYPES, type MealType} from '@/lib/domain'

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
    .max(MEAL_NAME_MAX_LENGTH, `Keep the name under ${MEAL_NAME_MAX_LENGTH} characters`),
  notes: z
    .string()
    .trim()
    .max(MEAL_NOTES_MAX_LENGTH, `Keep notes under ${MEAL_NOTES_MAX_LENGTH} characters`)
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
