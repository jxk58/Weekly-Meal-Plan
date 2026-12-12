import 'server-only'

import {and, asc, eq, isNull, lte, or, sql} from 'drizzle-orm'
import {z} from 'zod'

import {addDays, type IsoDate} from '@/lib/dates'
import {
  EXPIRING_SOON_DAYS,
  type InventoryItemInput,
  type InventoryView,
  itemsNeedingAttention,
} from '@/lib/inventory'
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

/**
 * Items for the dashboard's "Expiring soon" card (PRD §4.4): expired, expiring within
 * `EXPIRING_SOON_DAYS`, or in the fridge without an expiration date for two weeks, or one week
 * after coming out of the freezer (D-020). The query narrows the rows; `itemsNeedingAttention` applies the same rules as the
 * inventory list and sorts them.
 */
export const listItemsNeedingAttention = async (today: IsoDate): Promise<InventoryItem[]> => {
  const t = inventoryItems
  const candidates = await getDb()
    .select()
    .from(t)
    .where(
      or(
        lte(t.expirationDate, addDays(today, EXPIRING_SOON_DAYS)),
        and(eq(t.location, 'fridge'), isNull(t.expirationDate)),
      ),
    )
  return itemsNeedingAttention(candidates, today)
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

/**
 * Replace an item's fields. Moving it to another location records `today` as the day it moved,
 * which restarts the fridge clock, and where it came from (D-020). Returns null when the item no longer exists.
 */
export const updateInventoryItem = async (
  id: string,
  input: InventoryItemInput,
  today: IsoDate,
): Promise<InventoryItem | null> => {
  if (!isItemId(id)) return null
  const t = inventoryItems
  const [item] = await getDb()
    .update(t)
    .set({
      ...input,
      // In an UPDATE, column references on the right read the row before the update.
      locationChangedOn: sql`case when ${t.location} = ${input.location}::storage_location
        then ${t.locationChangedOn} else ${today}::date end`,
      previousLocation: sql`case when ${t.location} = ${input.location}::storage_location
        then ${t.previousLocation} else ${t.location} end`,
    })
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
