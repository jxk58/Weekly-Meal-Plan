'use server'

import {revalidatePath} from 'next/cache'
import {z} from 'zod'

import {setStoreActiveSchema, storeInputSchema, type StoreFormState} from '@/lib/grocery'
import {addStore, setStoreActive} from '@/server/services/grocery'

/** Stores feed the grocery list's store picker and sections, so both pages change. */
const revalidateStorePages = () => {
  revalidatePath('/settings')
  revalidatePath('/grocery')
}

export const addStoreAction = async (
  _previous: StoreFormState,
  formData: FormData,
): Promise<StoreFormState> => {
  const name = formData.get('name')
  const raw = {name: typeof name === 'string' ? name : ''}
  const parsed = storeInputSchema.safeParse(raw)
  if (!parsed.success) {
    return {status: 'error', errors: z.flattenError(parsed.error).fieldErrors, values: raw}
  }
  const result = await addStore(parsed.data)
  if (!result.ok) {
    return {status: 'error', errors: {[result.field]: [result.message]}, values: raw}
  }
  revalidateStorePages()
  return {status: 'success'}
}

export const setStoreActiveAction = async (formData: FormData): Promise<void> => {
  const parsed = setStoreActiveSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) return
  await setStoreActive(parsed.data.id, parsed.data.active)
  revalidateStorePages()
}
