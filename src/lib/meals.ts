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
    .max(MEAL_NAME_MAX_LENGTH, `Use at most ${MEAL_NAME_MAX_LENGTH} characters`)
    // The name field wraps like a text box, so a pasted line break becomes a space.
    .transform((value) => value.replace(/\s*[\r\n]+\s*/g, ' ')),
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
 * Column widths for the week row (D-022). With nothing open, the seven days share the width
 * equally. The day holding the open form gets 2.6 shares and the rest narrow, and below each
 * minimum the row scrolls sideways instead of wrapping.
 */
export const WEEK_COLUMN_MIN = '8.5rem'
export const NARROW_COLUMN_MIN = '7rem'
// On a phone the open day fills the visible row, so the form is never cut off.
export const EXPANDED_COLUMN_MIN = 'min(24rem, calc(100vw - 3rem))'
export const EXPANDED_COLUMN_SHARE = 2.6

export const weekColumns = (days: readonly IsoDate[], expandedDay: IsoDate | null): string => {
  return days
    .map((day) => {
      if (expandedDay === null) return `minmax(${WEEK_COLUMN_MIN}, 1fr)`
      if (day === expandedDay) return `minmax(${EXPANDED_COLUMN_MIN}, ${EXPANDED_COLUMN_SHARE}fr)`
      return `minmax(${NARROW_COLUMN_MIN}, 1fr)`
    })
    .join(' ')
}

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

/** `GET /api/meals` lists this many days from `from` unless `days` says otherwise (D-021). */
export const MEAL_LIST_DEFAULT_DAYS = 7
export const MEAL_LIST_MAX_DAYS = 31

/**
 * The query of `GET /api/meals` (D-021): `from` (a date, default today), `days` (1 to 31) and
 * `tz` (the caller's IANA zone).
 */
export const mealListQuerySchema = z.object({
  from: isoDateSchema.optional(),
  days: z.coerce
    .number({error: 'Use a whole number of days'})
    .int('Use a whole number of days')
    .min(1, 'Use at least 1 day')
    .max(MEAL_LIST_MAX_DAYS, `Use at most ${MEAL_LIST_MAX_DAYS} days`)
    .default(MEAL_LIST_DEFAULT_DAYS),
  tz: z.string().optional(),
})

export type MealListQuery = z.infer<typeof mealListQuerySchema>

/** The instant a meal slot is over, in the household's time zone. */
export const mealSlotEndsAt = (date: IsoDate, mealType: MealType, timeZone: string): number => {
  const {hour, minute} = MEAL_END_TIMES[mealType]
  return zonedTimeToEpochMs(date, hour, minute, timeZone)
}

/**
 * Each meal with the instant its slot ends, in the same order. A client finds the next meal by
 * skipping those whose `endsAt` has passed.
 */
export const withSlotEnds = <T extends {date: IsoDate; mealType: MealType}>(
  meals: readonly T[],
  timeZone: string,
): (T & {endsAt: number})[] => {
  return meals.map((meal) => ({
    ...meal,
    endsAt: mealSlotEndsAt(meal.date, meal.mealType, timeZone),
  }))
}
