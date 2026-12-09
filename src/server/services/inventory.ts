import 'server-only'

import {asc, eq, sql} from 'drizzle-orm'
import {z} from 'zod'

import type {InventoryItemInput, InventoryView} from '@/lib/inventory'
import {getDb} from '@/server/db/client'
import {type InventoryItem, inventoryItems} from '@/server/db/schema'

/**
 * Inventory items for the list (PRD §4.2), optionally for one location. Sorted by expiration
 * date with undated items last, or by name; ties fall back to name, then insertion order.
 */
export const listInventoryItems = async ({
  location,
  sort,
}: InventoryView): Promise<InventoryItem[]> => {
  const t = inventoryItems
  const name = sql`lower(${t.name})`
  const expiration = sql`${t.expirationDate} asc nulls last`
  const order = sort === 'name' ? [name, expiration] : [expiration, name]
  return getDb()
    .select()
    .from(t)
    .where(location ? eq(t.location, location) : undefined)
    .orderBy(...order, asc(t.createdAt), asc(t.id))
}

/** Ids come from URLs and forms. Anything that isn't a UUID can't match a row. */
const isItemId = (id: string): boolean => z.uuid().safeParse(id).success

/** One item, or null if it doesn't exist (including ids that aren't UUIDs). */
export const getInventoryItem = async (id: string): Promise<InventoryItem | null> => {
  if (!isItemId(id)) return null
  const [item] = await getDb().select().from(inventoryItems).where(eq(inventoryItems.id, id))
  return item ?? null
}

/** Add a batch. Duplicate names are separate rows (D-008). */
export const createInventoryItem = async (input: InventoryItemInput): Promise<InventoryItem> => {
  const [item] = await getDb().insert(inventoryItems).values(input).returning()
  return item!
}

/** Replace an item's fields. Returns null when the item no longer exists. */
export const updateInventoryItem = async (
  id: string,
  input: InventoryItemInput,
): Promise<InventoryItem | null> => {
  if (!isItemId(id)) return null
  const [item] = await getDb()
    .update(inventoryItems)
    .set(input)
    .where(eq(inventoryItems.id, id))
    .returning()
  return item ?? null
}

/** Remove an item that was used up, thrown out or no longer tracked. False if already gone. */
export const deleteInventoryItem = async (id: string): Promise<boolean> => {
  if (!isItemId(id)) return false
  const deleted = await getDb()
    .delete(inventoryItems)
    .where(eq(inventoryItems.id, id))
    .returning({id: inventoryItems.id})
  return deleted.length > 0
}
