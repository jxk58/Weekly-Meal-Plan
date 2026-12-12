'use server'

import {revalidatePath} from 'next/cache'
import {redirect} from 'next/navigation'
import {z} from 'zod'

import {type InventoryFormState, parseInventoryForm, readInventoryForm} from '@/lib/inventory'
import {
  createInventoryItem,
  deleteInventoryItem,
  updateInventoryItem,
} from '@/server/services/inventory'
import {getToday} from '@/server/time'

/** The dashboard's "Expiring soon" card shows inventory too. */
const revalidateInventory = (): void => {
  revalidatePath('/inventory')
  revalidatePath('/')
}

export const createInventoryItemAction = async (
  previous: InventoryFormState,
  formData: FormData,
): Promise<InventoryFormState> => {
  const values = readInventoryForm(formData)
  const attempt = previous.attempt + 1
  const parsed = parseInventoryForm(values)
  if (!parsed.success) return {values, errors: parsed.errors, attempt}

  await createInventoryItem(parsed.data)
  revalidateInventory()
  redirect('/inventory')
}

/** Bound to the item's id on the edit page: `updateInventoryItemAction.bind(null, id)`. */
export const updateInventoryItemAction = async (
  id: string,
  previous: InventoryFormState,
  formData: FormData,
): Promise<InventoryFormState> => {
  const values = readInventoryForm(formData)
  const attempt = previous.attempt + 1
  const parsed = parseInventoryForm(values)
  if (!parsed.success) return {values, errors: parsed.errors, attempt}

  const updated = await updateInventoryItem(id, parsed.data, await getToday())
  if (!updated) {
    return {values, attempt, message: 'This item no longer exists. It may have been removed.'}
  }
  revalidateInventory()
  redirect('/inventory')
}

const deleteSchema = z.object({id: z.uuid()})

export const deleteInventoryItemAction = async (formData: FormData): Promise<void> => {
  const parsed = deleteSchema.safeParse({id: formData.get('id')})
  // Deleting an item that is already gone is not an error: the list just refreshes.
  if (parsed.success) await deleteInventoryItem(parsed.data.id)
  revalidateInventory()
}
