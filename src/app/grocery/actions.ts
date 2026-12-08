'use server'

import {revalidatePath} from 'next/cache'
import {redirect} from 'next/navigation'
import {z} from 'zod'

import {
  type GroceryFormState,
  groceryItemInputSchema,
  groceryItemUpdateSchema,
  idSchema,
  setPurchasedSchema,
  setStoreActiveSchema,
  storeInputSchema,
  type StoreFormState,
} from '@/lib/grocery'
import {
  addGroceryItem,
  addStore,
  clearPurchasedGroceryItems,
  deleteGroceryItem,
  setGroceryItemPurchased,
  setStoreActive,
  updateGroceryItem,
} from '@/server/services/grocery'

const GROCERY_PATH = '/grocery'

/** The submitted text values, so a form can put them back after an error. */
const textValues = (formData: FormData, fields: readonly string[]): Record<string, string> => {
  const values: Record<string, string> = {}
  for (const field of fields) {
    const value = formData.get(field)
    if (typeof value === 'string') values[field] = value
  }
  return values
}

const ITEM_FIELDS = ['name', 'quantity', 'unit', 'storeId', 'notes'] as const

/** Missing fields become empty strings, so Zod reports "Enter a name" rather than a type error. */
const itemFields = (formData: FormData) => {
  return {
    name: '',
    quantity: '',
    unit: '',
    storeId: '',
    notes: '',
    ...textValues(formData, ITEM_FIELDS),
  }
}

export const addGroceryItemAction = async (
  _previous: GroceryFormState,
  formData: FormData,
): Promise<GroceryFormState> => {
  const raw = itemFields(formData)
  const parsed = groceryItemInputSchema.safeParse(raw)
  if (!parsed.success) {
    return {status: 'error', errors: z.flattenError(parsed.error).fieldErrors, values: raw}
  }
  const result = await addGroceryItem(parsed.data)
  if (!result.ok) {
    return {status: 'error', errors: {[result.field]: [result.message]}, values: raw}
  }
  revalidatePath(GROCERY_PATH)
  // Keep the store selected so several items for the same store go in quickly.
  return {status: 'success', values: {storeId: parsed.data.storeId}}
}

export const updateGroceryItemAction = async (
  _previous: GroceryFormState,
  formData: FormData,
): Promise<GroceryFormState> => {
  const raw = itemFields(formData)
  const parsed = groceryItemUpdateSchema.safeParse({...raw, id: formData.get('id')})
  if (!parsed.success) {
    const {fieldErrors} = z.flattenError(parsed.error)
    const {id: idErrors, ...errors} = fieldErrors
    if (idErrors) return {status: 'error', errors: {form: ['This item is no longer on the list']}}
    return {status: 'error', errors, values: raw}
  }
  const {id, ...input} = parsed.data
  const result = await updateGroceryItem(id, input)
  if (!result.ok) {
    return {status: 'error', errors: {[result.field]: [result.message]}, values: raw}
  }
  revalidatePath(GROCERY_PATH)
  redirect(GROCERY_PATH)
}

export const setPurchasedAction = async (formData: FormData): Promise<void> => {
  const parsed = setPurchasedSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) return
  await setGroceryItemPurchased(parsed.data.id, parsed.data.purchased)
  revalidatePath(GROCERY_PATH)
}

export const deleteGroceryItemAction = async (formData: FormData): Promise<void> => {
  const parsed = idSchema.safeParse({id: formData.get('id')})
  if (!parsed.success) return
  await deleteGroceryItem(parsed.data.id)
  revalidatePath(GROCERY_PATH)
}

export const clearPurchasedAction = async (): Promise<void> => {
  await clearPurchasedGroceryItems()
  revalidatePath(GROCERY_PATH)
}

export const addStoreAction = async (
  _previous: StoreFormState,
  formData: FormData,
): Promise<StoreFormState> => {
  const raw = {name: '', ...textValues(formData, ['name'])}
  const parsed = storeInputSchema.safeParse(raw)
  if (!parsed.success) {
    return {status: 'error', errors: z.flattenError(parsed.error).fieldErrors, values: raw}
  }
  const result = await addStore(parsed.data)
  if (!result.ok) {
    return {status: 'error', errors: {[result.field]: [result.message]}, values: raw}
  }
  revalidatePath(GROCERY_PATH)
  return {status: 'success'}
}

export const setStoreActiveAction = async (formData: FormData): Promise<void> => {
  const parsed = setStoreActiveSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) return
  await setStoreActive(parsed.data.id, parsed.data.active)
  revalidatePath(GROCERY_PATH)
}
