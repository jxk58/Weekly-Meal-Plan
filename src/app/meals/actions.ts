'use server'

import {revalidatePath} from 'next/cache'
import {redirect} from 'next/navigation'
import {z} from 'zod'

import {type IsoDate, parseIsoDate, weekStart} from '@/lib/dates'
import {type MealField, mealIdSchema, mealInputSchema} from '@/lib/meals'
import {addMeal, deleteMeal, updateMeal} from '@/server/services/meals'

export type MealFormState = {
  errors?: Partial<Record<MealField | 'form', string[]>>
  /** What the user typed, so the form can show it again next to the errors. */
  values?: Partial<Record<MealField, string>>
}

const MEAL_FIELDS = ['date', 'mealType', 'mealName', 'notes'] as const satisfies MealField[]

const text = (formData: FormData, name: string): string | undefined => {
  const value = formData.get(name)
  return typeof value === 'string' ? value : undefined
}

const readMealForm = (formData: FormData) => {
  const values: Partial<Record<MealField, string>> = {}
  for (const field of MEAL_FIELDS) values[field] = text(formData, field)
  return {values, parsed: mealInputSchema.safeParse(values)}
}

const weekUrl = (day: IsoDate): string => `/meals?week=${weekStart(day)}`

/** Show the week that holds the saved meal, with the form closed. */
const backToWeek = (day: IsoDate): never => {
  revalidatePath('/meals')
  redirect(weekUrl(day))
}

export const addMealAction = async (
  _previous: MealFormState,
  formData: FormData,
): Promise<MealFormState> => {
  const {values, parsed} = readMealForm(formData)
  if (!parsed.success) return {errors: z.flattenError(parsed.error).fieldErrors, values}

  await addMeal(parsed.data)
  return backToWeek(parsed.data.date)
}

export const updateMealAction = async (
  _previous: MealFormState,
  formData: FormData,
): Promise<MealFormState> => {
  const id = mealIdSchema.safeParse(text(formData, 'id'))
  const {values, parsed} = readMealForm(formData)
  if (!id.success) return {errors: {form: ['This meal could not be found.']}, values}
  if (!parsed.success) return {errors: z.flattenError(parsed.error).fieldErrors, values}

  const meal = await updateMeal(id.data, parsed.data)
  if (!meal) {
    return {errors: {form: ['This meal was deleted, so it could not be saved.']}, values}
  }
  return backToWeek(meal.date)
}

export const deleteMealAction = async (formData: FormData): Promise<void> => {
  const id = mealIdSchema.safeParse(text(formData, 'id'))
  // Deleting a meal that is already gone is fine: the result the user wanted holds either way.
  if (id.success) await deleteMeal(id.data)

  const week = parseIsoDate(text(formData, 'week') ?? '')
  revalidatePath('/meals')
  redirect(week ? weekUrl(week) : '/meals')
}
