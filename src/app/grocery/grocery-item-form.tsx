'use client'

import Link from 'next/link'
import {useActionState} from 'react'

import {addGroceryItemAction, updateGroceryItemAction} from '@/app/grocery/actions'
import {
  Field,
  FormError,
  INPUT_CLASS,
  invalidProps,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '@/components/form-parts'
import {
  GROCERY_NAME_MAX,
  GROCERY_NOTES_MAX,
  GROCERY_UNIT_MAX,
  type GroceryFormState,
} from '@/lib/grocery'

type StoreOption = {id: string; name: string; active: boolean}

/** The saved item being edited, with its quantity already formatted for the input. */
type EditableItem = {
  id: string
  name: string
  quantity: string
  unit: string
  storeId: string
  notes: string
}

type GroceryItemFormProps = {
  stores: StoreOption[]
  /** Omit to add a new item. */
  item?: EditableItem
}

const INITIAL_STATE: GroceryFormState = {status: 'idle'}

/**
 * Add or edit a grocery item. Errors come back from the Server Action through `useActionState`,
 * with the submitted values, so nothing typed is lost. Works without client JS too.
 */
export const GroceryItemForm: React.FC<GroceryItemFormProps> = ({stores, item}) => {
  const [state, formAction, pending] = useActionState(
    item ? updateGroceryItemAction : addGroceryItemAction,
    INITIAL_STATE,
  )
  const errors = state.errors ?? {}
  const values = {...item, ...state.values}
  // A store kept from the last submit may have been deactivated since; don't let the browser
  // quietly fall back to the first option instead.
  const storeId = stores.some((store) => store.id === values.storeId) ? values.storeId : ''
  const prefix = item ? 'edit' : 'add'
  const id = (field: string) => `${prefix}-${field}`

  if (stores.length === 0) {
    return (
      <p className="text-muted">
        There are no active stores. Add or reactivate one in <Link href="/settings">Settings</Link>{' '}
        first.
      </p>
    )
  }

  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-6" noValidate>
      {item ? <input type="hidden" name="id" value={item.id} /> : null}
      <Field id={id('name')} label="Item" errors={errors.name} className="sm:col-span-3">
        <input
          id={id('name')}
          name="name"
          required
          maxLength={GROCERY_NAME_MAX}
          defaultValue={values.name ?? ''}
          className={INPUT_CLASS}
          {...invalidProps(id('name'), errors.name)}
        />
      </Field>
      <Field id={id('quantity')} label="Quantity" errors={errors.quantity}>
        <input
          id={id('quantity')}
          name="quantity"
          inputMode="decimal"
          defaultValue={values.quantity ?? ''}
          className={INPUT_CLASS}
          {...invalidProps(id('quantity'), errors.quantity)}
        />
      </Field>
      <Field id={id('unit')} label="Unit" errors={errors.unit}>
        <input
          id={id('unit')}
          name="unit"
          maxLength={GROCERY_UNIT_MAX}
          placeholder="lb, bag…"
          defaultValue={values.unit ?? ''}
          className={INPUT_CLASS}
          {...invalidProps(id('unit'), errors.unit)}
        />
      </Field>
      <Field id={id('storeId')} label="Store" errors={errors.storeId}>
        {/* React applies a select's defaultValue only on mount, and resets the form after each
            submit, so remount it when the action hands back a different store. */}
        <select
          key={storeId}
          id={id('storeId')}
          name="storeId"
          required
          defaultValue={storeId}
          className={INPUT_CLASS}
          {...invalidProps(id('storeId'), errors.storeId)}
        >
          <option value="" disabled>
            Choose…
          </option>
          {stores.map((store) => (
            <option key={store.id} value={store.id}>
              {store.active ? store.name : `${store.name} (inactive)`}
            </option>
          ))}
        </select>
      </Field>
      <Field id={id('notes')} label="Notes" errors={errors.notes} className="sm:col-span-5">
        <input
          id={id('notes')}
          name="notes"
          maxLength={GROCERY_NOTES_MAX}
          placeholder="Optional"
          defaultValue={values.notes ?? ''}
          className={INPUT_CLASS}
          {...invalidProps(id('notes'), errors.notes)}
        />
      </Field>
      <div className="flex items-end gap-2">
        <button type="submit" disabled={pending} className={PRIMARY_BUTTON_CLASS}>
          {item ? 'Save' : 'Add'}
        </button>
        {item ? (
          <Link href="/grocery" className={SECONDARY_BUTTON_CLASS}>
            Cancel
          </Link>
        ) : null}
      </div>
      <div className="sm:col-span-6" aria-live="polite">
        <FormError errors={errors.form} />
      </div>
    </form>
  )
}
