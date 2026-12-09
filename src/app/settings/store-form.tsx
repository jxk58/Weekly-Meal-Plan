'use client'

import {useActionState} from 'react'

import {addStoreAction} from '@/app/settings/actions'
import {Field, INPUT_CLASS, invalidProps, PRIMARY_BUTTON_CLASS} from '@/components/form-parts'
import {STORE_NAME_MAX, type StoreFormState} from '@/lib/grocery'

const INITIAL_STATE: StoreFormState = {status: 'idle'}

export const StoreForm: React.FC = () => {
  const [state, formAction, pending] = useActionState(addStoreAction, INITIAL_STATE)
  const errors = state.errors?.name

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2" noValidate>
      <Field id="store-name" label="New store" errors={errors} className="min-w-0 flex-1">
        <input
          id="store-name"
          name="name"
          required
          maxLength={STORE_NAME_MAX}
          defaultValue={state.values?.name ?? ''}
          className={INPUT_CLASS}
          {...invalidProps('store-name', errors)}
        />
      </Field>
      <button type="submit" disabled={pending} className={PRIMARY_BUTTON_CLASS}>
        Add store
      </button>
    </form>
  )
}
