'use client'

import Link from 'next/link'
import {useRouter} from 'next/navigation'
import {useActionState, useId, useLayoutEffect, useRef, useState} from 'react'

import {
  DISCARD_LINK_ATTRIBUTE,
  DISCARD_MESSAGE,
  formIsDirty,
  useUnsavedChangesGuard,
} from '@/components/unsaved-changes'
import type {IsoDate} from '@/lib/dates'
import {labelFor, MEAL_TYPES, type MealType} from '@/lib/domain'
import {MEAL_NAME_MAX_LENGTH, MEAL_NOTES_MAX_LENGTH, type MealField} from '@/lib/meals'

import {
  addMealAction,
  deleteMealAction,
  type MealFormState,
  updateMealAction,
} from '@/app/meals/actions'

type MealFormProps = {
  /** Present when editing an existing meal. Adding fixes the date and meal type to the slot. */
  id?: string
  date: IsoDate
  mealType: MealType
  mealName?: string
  notes?: string | null
  cancelHref: string
  /** Editing only: the URL that asks to confirm the delete, and the one that backs out of it. */
  deleteHref?: string
  editHref?: string
  /** Editing only: show the "Delete this meal?" confirmation (D-022). */
  confirmingDelete?: boolean
}

const initialState: MealFormState = {}

// D-022: 48px fields that show their whole value.
const inputClass =
  'block min-h-12 w-full rounded-md border border-border bg-background px-3 py-2.5 text-base text-foreground aria-invalid:border-red-600 dark:aria-invalid:border-red-400'

/** Grow a text box to fit its text, so a long meal name wraps instead of scrolling out of view. */
const fitHeight = (element: HTMLTextAreaElement | null) => {
  if (!element) return
  element.style.height = 'auto'
  element.style.height = `${element.scrollHeight + element.offsetHeight - element.clientHeight}px`
}

export const MealForm: React.FC<MealFormProps> = ({
  id,
  date,
  mealType,
  mealName = '',
  notes = '',
  cancelHref,
  deleteHref,
  editHref,
  confirmingDelete = false,
}) => {
  const editing = id !== undefined
  const [state, formAction, pending] = useActionState(
    editing ? updateMealAction : addMealAction,
    initialState,
  )
  const router = useRouter()
  const formRef = useRef<HTMLFormElement>(null)
  const nameRef = useRef<HTMLTextAreaElement>(null)
  const [edited, setEdited] = useState(false)
  const fieldId = useId()
  const values = state.values ?? {}
  const errors = state.errors ?? {}

  // A form that came back with errors still holds unsaved input, even though its fields now
  // match what they were rendered with.
  const dirty = edited || state.values !== undefined
  useUnsavedChangesGuard(dirty)

  useLayoutEffect(() => {
    const name = nameRef.current
    if (!name) return
    fitHeight(name)
    // The day widens after the form opens (and the window can resize), so refit when the
    // field's width changes.
    let width = name.clientWidth
    const observer = new ResizeObserver(() => {
      if (name.clientWidth === width) return
      width = name.clientWidth
      fitHeight(name)
    })
    observer.observe(name)
    return () => observer.disconnect()
  }, [state])

  const onInput = (event: React.FormEvent<HTMLFormElement>) => {
    setEdited(formIsDirty(event.currentTarget))
    if (event.target === nameRef.current) fitHeight(nameRef.current)
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLFormElement>) => {
    const form = event.currentTarget
    if (event.key === 'Escape') {
      event.preventDefault()
      if (!dirty || window.confirm(DISCARD_MESSAGE)) router.push(cancelHref)
      return
    }
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    // Enter saves from the meal name (a wrapping text box, so it needs help); in notes, Enter
    // starts a new line and Ctrl or Cmd + Enter saves.
    const fromName = event.target === nameRef.current && !event.shiftKey
    const withModifier =
      event.target instanceof HTMLTextAreaElement && (event.ctrlKey || event.metaKey)
    if (fromName || withModifier) {
      event.preventDefault()
      form.requestSubmit()
    }
  }

  /** Props that tie an input to its error message for screen readers. */
  const describe = (field: MealField) =>
    errors[field]
      ? {'aria-invalid': true, 'aria-describedby': `${fieldId}-${field}-error`}
      : undefined

  const fieldError = (field: MealField) =>
    errors[field] ? (
      <p id={`${fieldId}-${field}-error`} className="mt-1 text-sm text-red-700 dark:text-red-400">
        {errors[field][0]}
      </p>
    ) : null

  return (
    <form
      ref={formRef}
      action={formAction}
      onInput={onInput}
      onKeyDown={onKeyDown}
      aria-label={editing ? 'Edit meal' : `Add ${mealType}`}
      className="mt-2 space-y-4 rounded-lg border border-border bg-background/40 p-4"
    >
      {errors.form ? (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {errors.form[0]}
        </p>
      ) : null}

      {editing ? (
        <>
          <input type="hidden" name="id" value={id} />
          {/* The week to return to after a delete: the one the meal was opened from. */}
          <input type="hidden" name="week" value={date} />
          <div>
            <label htmlFor={`${fieldId}-date`} className="mb-1 block text-sm font-medium">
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
            <label htmlFor={`${fieldId}-mealType`} className="mb-1 block text-sm font-medium">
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
        <label htmlFor={`${fieldId}-mealName`} className="mb-1 block text-sm font-medium">
          Meal name
        </label>
        <textarea
          ref={nameRef}
          id={`${fieldId}-mealName`}
          name="mealName"
          rows={1}
          required
          maxLength={MEAL_NAME_MAX_LENGTH}
          autoFocus
          autoComplete="off"
          defaultValue={values.mealName ?? mealName}
          className={`${inputClass} resize-none overflow-hidden`}
          {...describe('mealName')}
        />
        {fieldError('mealName')}
      </div>

      <div>
        <label htmlFor={`${fieldId}-notes`} className="mb-1 block text-sm font-medium">
          Notes <span className="font-normal text-muted">(optional)</span>
        </label>
        <textarea
          id={`${fieldId}-notes`}
          name="notes"
          rows={5}
          maxLength={MEAL_NOTES_MAX_LENGTH}
          defaultValue={values.notes ?? notes ?? ''}
          className={`${inputClass} min-h-32`}
          {...describe('notes')}
        />
        {fieldError('notes')}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="submit"
          disabled={pending}
          className="min-h-12 rounded-md bg-accent px-6 font-semibold text-background disabled:opacity-60"
        >
          {pending ? 'Saving…' : editing ? 'Save' : 'Add meal'}
        </button>
        <Link
          href={cancelHref}
          className="inline-flex min-h-12 items-center rounded-md border border-border px-4 font-medium"
          {...{[DISCARD_LINK_ATTRIBUTE]: ''}}
        >
          Cancel
        </Link>
        {editing && deleteHref && !confirmingDelete ? (
          <Link
            href={deleteHref}
            className="ml-auto text-sm text-red-700 underline dark:text-red-400"
            {...{[DISCARD_LINK_ATTRIBUTE]: ''}}
          >
            Delete meal
          </Link>
        ) : null}
      </div>

      {editing && confirmingDelete ? (
        <div
          role="group"
          aria-labelledby={`${fieldId}-delete-question`}
          className="space-y-3 rounded-md border border-red-600/50 p-3 dark:border-red-400/50"
        >
          <p id={`${fieldId}-delete-question`} className="font-medium break-words">
            Delete “{mealName}”? This can’t be undone.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="submit"
              formAction={deleteMealAction}
              formNoValidate
              className="min-h-12 rounded-md bg-red-700 px-4 font-semibold text-white dark:bg-red-400 dark:text-background"
              aria-label={`Delete ${mealName}`}
            >
              Delete meal
            </button>
            {editHref ? (
              <Link href={editHref} {...{[DISCARD_LINK_ATTRIBUTE]: ''}}>
                Keep meal
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
    </form>
  )
}
