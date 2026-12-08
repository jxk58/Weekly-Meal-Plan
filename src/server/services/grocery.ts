import 'server-only'

import {asc, eq, or, sql} from 'drizzle-orm'

import {groupByStore, type GroceryItemInput, type StoreInput} from '@/lib/grocery'
import {getDb} from '@/server/db/client'
import {groceryItems, stores, type GroceryItem, type Store} from '@/server/db/schema'

/** A rule the input broke that only the database can know about, tied to a form field. */
export type ServiceResult<Field extends string> =
  {ok: true} | {ok: false; field: Field | 'form'; message: string}

export type StoreGroup = {store: Store; items: GroceryItem[]}

const byStoreName = () => [asc(sql`lower(${stores.name})`), asc(stores.id)]

/**
 * The grocery list grouped by store (PRD §4.3). Stores are in name order and only appear when
 * they have items, including inactive ones (D-009). Within a store, items still to buy come
 * first, then purchased ones, each in the order they were added (D-016).
 */
export const getGroceryList = async (): Promise<StoreGroup[]> => {
  const rows = await getDb()
    .select({store: stores, item: groceryItems})
    .from(groceryItems)
    .innerJoin(stores, eq(groceryItems.storeId, stores.id))
    .orderBy(
      ...byStoreName(),
      asc(groceryItems.purchased),
      asc(groceryItems.createdAt),
      asc(groceryItems.id),
    )
  return groupByStore(rows)
}

export const getGroceryItem = async (id: string): Promise<GroceryItem | undefined> => {
  const [item] = await getDb().select().from(groceryItems).where(eq(groceryItems.id, id))
  return item
}

/** Every store, active or not, in name order. */
export const listStores = async (): Promise<Store[]> => {
  return getDb()
    .select()
    .from(stores)
    .orderBy(...byStoreName())
}

/**
 * Stores a grocery item form can offer: the active ones, plus `includeStoreId` even if it's
 * inactive, so editing an item doesn't force it off its current store (D-016).
 */
export const listSelectableStores = async (includeStoreId?: string): Promise<Store[]> => {
  const visible = includeStoreId
    ? or(eq(stores.active, true), eq(stores.id, includeStoreId))
    : eq(stores.active, true)
  return getDb()
    .select()
    .from(stores)
    .where(visible)
    .orderBy(...byStoreName())
}

const findStore = async (id: string): Promise<Store | undefined> => {
  const [store] = await getDb().select().from(stores).where(eq(stores.id, id))
  return store
}

const INACTIVE_STORE = {
  ok: false,
  field: 'storeId',
  message: 'Choose an active store',
} as const

const ITEM_GONE = {
  ok: false,
  field: 'form',
  message: 'This item is no longer on the list',
} as const

export const addGroceryItem = async (
  input: GroceryItemInput,
): Promise<ServiceResult<keyof GroceryItemInput>> => {
  const store = await findStore(input.storeId)
  if (!store?.active) return INACTIVE_STORE
  await getDb().insert(groceryItems).values(input)
  return {ok: true}
}

/** Edit an item. It may stay on its current store even if that store was deactivated. */
export const updateGroceryItem = async (
  id: string,
  input: GroceryItemInput,
): Promise<ServiceResult<keyof GroceryItemInput>> => {
  const item = await getGroceryItem(id)
  if (!item) return ITEM_GONE
  if (input.storeId !== item.storeId) {
    const store = await findStore(input.storeId)
    if (!store?.active) return INACTIVE_STORE
  }
  const updated = await getDb()
    .update(groceryItems)
    .set(input)
    .where(eq(groceryItems.id, id))
    .returning({id: groceryItems.id})
  // Removed or cleared by another tab between the read above and this write.
  if (updated.length === 0) return ITEM_GONE
  return {ok: true}
}

export const setGroceryItemPurchased = async (id: string, purchased: boolean): Promise<void> => {
  await getDb().update(groceryItems).set({purchased}).where(eq(groceryItems.id, id))
}

export const deleteGroceryItem = async (id: string): Promise<void> => {
  await getDb().delete(groceryItems).where(eq(groceryItems.id, id))
}

/** Remove every purchased item. Items still to buy are never touched (PRD §4.3). */
export const clearPurchasedGroceryItems = async (): Promise<void> => {
  await getDb().delete(groceryItems).where(eq(groceryItems.purchased, true))
}

const UNIQUE_VIOLATION = '23505'

const isUniqueViolation = (error: unknown): boolean => {
  for (let e: unknown = error; e instanceof Error; e = e.cause) {
    if ('code' in e && e.code === UNIQUE_VIOLATION) return true
  }
  return false
}

/** Add a store. Names are unique ignoring case (D-009). */
export const addStore = async (input: StoreInput): Promise<ServiceResult<'name'>> => {
  const db = getDb()
  const [existing] = await db
    .select()
    .from(stores)
    .where(sql`lower(${stores.name}) = lower(${input.name})`)
  if (existing) {
    const message = existing.active
      ? `${existing.name} is already a store`
      : `${existing.name} is already a store but inactive. Reactivate it instead`
    return {ok: false, field: 'name', message}
  }
  try {
    await db.insert(stores).values(input)
  } catch (error) {
    // Another request added the same name between the check and the insert.
    if (isUniqueViolation(error)) {
      return {ok: false, field: 'name', message: `${input.name} is already a store`}
    }
    throw error
  }
  return {ok: true}
}

/** Stores are retired, never deleted, so their items keep a home (D-009). */
export const setStoreActive = async (id: string, active: boolean): Promise<void> => {
  await getDb().update(stores).set({active}).where(eq(stores.id, id))
}
