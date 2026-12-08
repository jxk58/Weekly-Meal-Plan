'use client'

import Link from 'next/link'
import {useActionState, useId} from 'react'

import type {IsoDate} from '@/lib/dates'
import {labelFor, MEAL_TYPES, type MealType} from '@/lib/domain'
import {MEAL_NAME_MAX_LENGTH, MEAL_NOTES_MAX_LENGTH, type MealField} from '@/lib/meals'

import {addMealAction, type MealFormState, updateMealAction} from '@/app/meals/actions'

type MealFormProps = {
  /** Present when editing an existing meal. Adding fixes the date and meal type to the slot. */
  id?: string
  date: IsoDate
  mealType: MealType
  mealName?: string
  notes?: string | null
  cancelHref: string
}

const initialState: MealFormState = {}

const inputClass =
  'w-full rounded-md border border-border bg-background px-2 py-1 text-foreground aria-invalid:border-red-600 dark:aria-invalid:border-red-400'

export const MealForm: React.FC<MealFormProps> = ({
  id,
  date,
  mealType,
  mealName = '',
  notes = '',
  cancelHref,
}) => {
  const editing = id !== undefined
  const [state, formAction, pending] = useActionState(
    editing ? updateMealAction : addMealAction,
    initialState,
  )
  const fieldId = useId()
  const values = state.values ?? {}
  const errors = state.errors ?? {}

  /** Props that tie an input to its error message for screen readers. */
  const describe = (field: MealField) =>
    errors[field]
      ? {'aria-invalid': true, 'aria-describedby': `${fieldId}-${field}-error`}
      : undefined

  const fieldError = (field: MealField) =>
    errors[field] ? (
      <p id={`${fieldId}-${field}-error`} className="text-sm text-red-700 dark:text-red-400">
        {errors[field][0]}
      </p>
    ) : null

  return (
    <form
      action={formAction}
      aria-label={editing ? 'Edit meal' : `Add ${mealType}`}
      className="mt-1 space-y-2 rounded-lg border border-border p-2"
    >
      {errors.form ? (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {errors.form[0]}
        </p>
      ) : null}

      {editing ? (
        <>
          <input type="hidden" name="id" value={id} />
          <div>
            <label htmlFor={`${fieldId}-date`} className="block text-sm font-medium">
              Date
            </label>
            <input
              id={`${fieldId}-date`}
              name="date"
              type="date"
              required
              defaultValue={values.date ?? date}
              className={inputClass}
              {...describe('date')}
            />
            {fieldError('date')}
          </div>
          <div>
            <label htmlFor={`${fieldId}-mealType`} className="block text-sm font-medium">
              Meal
            </label>
            <select
              id={`${fieldId}-mealType`}
              name="mealType"
              defaultValue={values.mealType ?? mealType}
              className={inputClass}
              {...describe('mealType')}
            >
              {MEAL_TYPES.map((type) => (
                <option key={type} value={type}>
                  {labelFor(type)}
                </option>
              ))}
            </select>
            {fieldError('mealType')}
          </div>
        </>
      ) : (
        <>
          <input type="hidden" name="date" value={date} />
          <input type="hidden" name="mealType" value={mealType} />
          {fieldError('date')}
          {fieldError('mealType')}
        </>
      )}

      <div>
        <label htmlFor={`${fieldId}-mealName`} className="block text-sm font-medium">
          Meal name
        </label>
        <input
          id={`${fieldId}-mealName`}
          name="mealName"
          required
          maxLength={MEAL_NAME_MAX_LENGTH}
          autoFocus
          autoComplete="off"
          defaultValue={values.mealName ?? mealName}
          className={inputClass}
          {...describe('mealName')}
        />
        {fieldError('mealName')}
      </div>

      <div>
        <label htmlFor={`${fieldId}-notes`} className="block text-sm font-medium">
          Notes <span className="font-normal text-muted">(optional)</span>
        </label>
        <textarea
          id={`${fieldId}-notes`}
          name="notes"
          rows={2}
          maxLength={MEAL_NOTES_MAX_LENGTH}
          defaultValue={values.notes ?? notes ?? ''}
          className={inputClass}
          {...describe('notes')}
        />
        {fieldError('notes')}
      </div>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-accent px-3 py-1 font-medium text-background disabled:opacity-60"
        >
          {pending ? 'Saving…' : editing ? 'Save' : 'Add meal'}
        </button>
        <Link href={cancelHref}>Cancel</Link>
      </div>
    </form>
  )
}
