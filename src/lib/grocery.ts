/**
 * Grocery list rules shared by the forms, Server Actions and services (PRD §4.3, D-010, D-013).
 * Pure and isomorphic: no database or Next.js imports.
 */
import {z} from 'zod'

export const GROCERY_NAME_MAX = 200
export const GROCERY_UNIT_MAX = 30
export const GROCERY_NOTES_MAX = 500
export const STORE_NAME_MAX = 60

/** Digits with an optional decimal point, such as `2`, `1.5`, `.5` or `3.`. */
const QUANTITY_SHAPE = /^(\d+\.?\d*|\.\d+)$/
/** `numeric(10, 3)`: up to 7 digits before the point and 3 after. Checked on the string, not a float. */
const QUANTITY_INTEGER_DIGITS = 7
const QUANTITY_DECIMAL_DIGITS = 3

/** Required text: trimmed, not blank, bounded. */
const requiredText = (label: string, max: number) => {
  return z
    .string(`Enter a ${label}`)
    .trim()
    .min(1, `Enter a ${label}`)
    .max(max, `Use ${max} characters or fewer`)
}

/** Optional text: trimmed, and an empty value becomes `null`. */
const optionalText = (max: number) => {
  return z
    .string()
    .trim()
    .max(max, `Use ${max} characters or fewer`)
    .transform((value) => (value === '' ? null : value))
}

/**
 * An optional non-negative decimal typed by hand (D-010). Empty means "no quantity". The value
 * stays a string, which is how Drizzle reads and writes `numeric`, so nothing is lost to floats.
 */
const optionalQuantity = z
  .string()
  .trim()
  .refine((value) => value === '' || QUANTITY_SHAPE.test(value), {
    message: 'Enter a number of 0 or more, like 2 or 1.5',
    abort: true,
  })
  .refine((value) => (value.split('.')[1] ?? '').length <= QUANTITY_DECIMAL_DIGITS, {
    message: 'Use at most 3 decimal places',
    abort: true,
  })
  .refine((value) => value.split('.')[0]!.replace(/^0+/, '').length <= QUANTITY_INTEGER_DIGITS, {
    message: 'Enter a number below 10,000,000',
  })
  .transform((value) => (value === '' ? null : value))

export const groceryItemInputSchema = z.object({
  name: requiredText('name', GROCERY_NAME_MAX),
  quantity: optionalQuantity,
  unit: optionalText(GROCERY_UNIT_MAX),
  storeId: z.uuid('Choose a store'),
  notes: optionalText(GROCERY_NOTES_MAX),
})

export type GroceryItemInput = z.infer<typeof groceryItemInputSchema>
export type GroceryItemField = keyof GroceryItemInput

export const groceryItemUpdateSchema = groceryItemInputSchema.extend({id: z.uuid()})

export const setPurchasedSchema = z.object({
  id: z.uuid(),
  purchased: z.enum(['true', 'false']).transform((value) => value === 'true'),
})

export const idSchema = z.object({id: z.uuid()})

export const storeInputSchema = z.object({
  name: requiredText('store name', STORE_NAME_MAX),
})

export type StoreInput = z.infer<typeof storeInputSchema>

export const setStoreActiveSchema = z.object({
  id: z.uuid(),
  active: z.enum(['true', 'false']).transform((value) => value === 'true'),
})

/** What a form shows after a submit: field errors and the values to put back in the inputs. */
export type FormState<Field extends string> = {
  status: 'idle' | 'error' | 'success'
  errors?: Partial<Record<Field | 'form', string[]>>
  values?: Partial<Record<Field, string>>
}

export type GroceryFormState = FormState<GroceryItemField>
export type StoreFormState = FormState<'name'>

/** `"1.500"` → `"1.5"`, `"2.000"` → `"2"`. Drizzle returns `numeric` with trailing zeros. */
export const formatQuantity = (quantity: string): string => {
  if (!quantity.includes('.')) return quantity
  return quantity.replace(/0+$/, '').replace(/\.$/, '')
}

/** The amount line for an item, such as "2 lb", "3" or "bag". Empty when neither is set. */
export const formatAmount = (quantity: string | null, unit: string | null): string => {
  return [quantity === null ? null : formatQuantity(quantity), unit]
    .filter((part) => part !== null && part !== '')
    .join(' ')
}

/**
 * Turn rows that are already sorted by store into one group per store, keeping the row order.
 * Stores without rows don't appear.
 */
export const groupByStore = <S extends {id: string}, I>(
  rows: readonly {store: S; item: I}[],
): {store: S; items: I[]}[] => {
  const groups: {store: S; items: I[]}[] = []
  for (const {store, item} of rows) {
    const last = groups.at(-1)
    if (last && last.store.id === store.id) last.items.push(item)
    else groups.push({store, items: [item]})
  }
  return groups
}

/** True if any group holds a purchased item waiting to be cleared. */
export const hasPurchasedItems = (
  groups: readonly {items: readonly {purchased: boolean}[]}[],
): boolean => {
  return groups.some((group) => group.items.some((item) => item.purchased))
}
