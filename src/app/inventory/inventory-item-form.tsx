'use client'

import Link from 'next/link'
import {useActionState} from 'react'

import {labelFor, STORAGE_LOCATIONS} from '@/lib/domain'
import {
  type InventoryField,
  type InventoryFormState,
  type InventoryFormValues,
  NAME_MAX_LENGTH,
  UNIT_MAX_LENGTH,
} from '@/lib/inventory'

type InventoryItemFormProps = {
  action: (state: InventoryFormState, formData: FormData) => Promise<InventoryFormState>
  initialValues: InventoryFormValues
  submitLabel: string
}

const inputClass =
  'w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground aria-invalid:border-danger'

type FieldProps = {
  name: InventoryField
  label: string
  hint?: string
  errors?: string[]
  children: (props: {
    id: string
    name: InventoryField
    'aria-invalid': true | undefined
    'aria-describedby': string | undefined
  }) => React.ReactNode
}

const Field: React.FC<FieldProps> = ({name, label, hint, errors, children}) => {
  const id = `inventory-${name}`
  const describedBy = [hint ? `${id}-hint` : null, errors?.length ? `${id}-error` : null]
    .filter(Boolean)
    .join(' ')
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block font-medium">
        {label}
      </label>
      {children({
        id,
        name,
        'aria-invalid': errors?.length ? true : undefined,
        'aria-describedby': describedBy || undefined,
      })}
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
      {errors?.length ? (
        <p id={`${id}-error`} className="text-sm text-danger">
          {errors.join(' ')}
        </p>
      ) : null}
    </div>
  )
}

/** Add and edit form. Works without JavaScript; with it, errors render without a reload. */
export const InventoryItemForm: React.FC<InventoryItemFormProps> = ({
  action,
  initialValues,
  submitLabel,
}) => {
  const [state, formAction, pending] = useActionState(action, {
    values: initialValues,
    attempt: 0,
  })
  const {values, errors} = state

  return (
    // Remount on each submit so the inputs show the values the server sent back.
    <form key={state.attempt} action={formAction} noValidate className="space-y-4">
      {state.message ? (
        <p role="alert" className="rounded-lg border border-danger px-3 py-2 text-danger">
          {state.message}
        </p>
      ) : null}

      <Field name="name" label="Name" errors={errors?.name}>
        {(props) => (
          <input
            {...props}
            type="text"
            required
            maxLength={NAME_MAX_LENGTH}
            autoComplete="off"
            defaultValue={values.name}
            className={inputClass}
          />
        )}
      </Field>

      <div className="grid grid-cols-2 gap-4">
        <Field name="quantity" label="Quantity" errors={errors?.quantity}>
          {(props) => (
            <input
              {...props}
              type="text"
              inputMode="decimal"
              required
              autoComplete="off"
              defaultValue={values.quantity}
              className={inputClass}
            />
          )}
        </Field>
        <Field name="unit" label="Unit (optional)" errors={errors?.unit}>
          {(props) => (
            <input
              {...props}
              type="text"
              maxLength={UNIT_MAX_LENGTH}
              placeholder="e.g. lb, cans"
              autoComplete="off"
              defaultValue={values.unit}
              className={inputClass}
            />
          )}
        </Field>
      </div>

      <Field name="location" label="Storage location" errors={errors?.location}>
        {(props) => (
          <select {...props} required defaultValue={values.location} className={inputClass}>
            {STORAGE_LOCATIONS.map((location) => (
              <option key={location} value={location}>
                {labelFor(location)}
              </option>
            ))}
          </select>
        )}
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="dateAdded" label="Date added" errors={errors?.dateAdded}>
          {(props) => (
            <input
              {...props}
              type="date"
              required
              defaultValue={values.dateAdded}
              className={inputClass}
            />
          )}
        </Field>
        <Field
          name="expirationDate"
          label="Expiration date (optional)"
          hint="Leave blank if it doesn't expire."
          errors={errors?.expirationDate}
        >
          {(props) => (
            <input
              {...props}
              type="date"
              defaultValue={values.expirationDate}
              className={inputClass}
            />
          )}
        </Field>
      </div>

      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-accent px-4 py-2 font-semibold text-surface disabled:opacity-60"
        >
          {pending ? 'Saving…' : submitLabel}
        </button>
        <Link href="/inventory">Cancel</Link>
      </div>
    </form>
  )
}
