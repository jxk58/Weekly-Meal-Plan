/**
 * Drizzle schema. drizzle-kit reads this file directly, so use relative imports (no "@/" alias)
 * and keep it free of server-only code.
 *
 * Column names are camelCase here and snake_case in Postgres (`casing: "snake_case"`).
 * Calendar dates are `date` columns in string mode (`YYYY-MM-DD`, D-003). Audit timestamps are
 * `timestamptz` and set by the database.
 *
 * Every table enables row level security with no policies (D-011). The app connects as the
 * table owner, which RLS doesn't restrict, while Supabase's public Data API roles see nothing.
 */
import {sql} from 'drizzle-orm'
import {
  boolean,
  check,
  date,
  index,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

import {MEAL_TYPES, STORAGE_LOCATIONS} from '../../lib/domain'

export const mealType = pgEnum('meal_type', MEAL_TYPES)
export const storageLocation = pgEnum('storage_location', STORAGE_LOCATIONS)

/** Shared columns: a random UUID key and database-managed audit timestamps (UTC). */
const id = () => uuid().primaryKey().defaultRandom()
const timestamps = () => ({
  createdAt: timestamp({withTimezone: true}).notNull().defaultNow(),
  updatedAt: timestamp({withTimezone: true})
    .notNull()
    .defaultNow()
    .$onUpdate(() => sql`now()`),
})

/** Quantities are exact non-negative decimals, never floats. Drizzle returns them as strings. */
const quantity = () => numeric({precision: 10, scale: 3})

/** PRD §4.1: one row per planned meal. A slot (date + meal type) can hold several (D-007). */
export const mealPlanEntries = pgTable(
  'meal_plan_entries',
  {
    id: id(),
    date: date({mode: 'string'}).notNull(),
    mealType: mealType().notNull(),
    mealName: text().notNull(),
    notes: text(),
    ...timestamps(),
  },
  (t) => [
    index('meal_plan_entries_date_meal_type_idx').on(t.date, t.mealType),
    check('meal_plan_entries_meal_name_not_blank', sql`btrim(${t.mealName}) <> ''`),
  ],
).enableRLS()

/** PRD §4.2. Duplicate names are separate rows (D-008). */
export const inventoryItems = pgTable(
  'inventory_items',
  {
    id: id(),
    name: text().notNull(),
    quantity: quantity().notNull(),
    unit: text(),
    location: storageLocation().notNull(),
    dateAdded: date({mode: 'string'}).notNull(),
    expirationDate: date({mode: 'string'}),
    /** When the item last moved to its current location; null if it never moved (D-020). */
    locationChangedOn: date({mode: 'string'}),
    /** Where the item was before that move; null if it never moved (D-020). */
    previousLocation: storageLocation(),
    ...timestamps(),
  },
  (t) => [
    index('inventory_items_location_idx').on(t.location),
    index('inventory_items_expiration_date_idx').on(t.expirationDate),
    check('inventory_items_name_not_blank', sql`btrim(${t.name}) <> ''`),
    check('inventory_items_quantity_non_negative', sql`${t.quantity} >= 0`),
  ],
).enableRLS()

/** PRD §4.3: stores are rows, seeded with Costco and Trader Joe's (D-009). */
export const stores = pgTable(
  'stores',
  {
    id: id(),
    name: text().notNull(),
    active: boolean().notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('stores_name_key').on(sql`lower(${t.name})`),
    check('stores_name_not_blank', sql`btrim(${t.name}) <> ''`),
  ],
).enableRLS()

/** PRD §4.3. Quantity is optional on the shopping list (D-010). */
export const groceryItems = pgTable(
  'grocery_items',
  {
    id: id(),
    name: text().notNull(),
    quantity: quantity(),
    unit: text(),
    storeId: uuid()
      .notNull()
      .references(() => stores.id, {onDelete: 'restrict'}),
    notes: text(),
    purchased: boolean().notNull().default(false),
    ...timestamps(),
  },
  (t) => [
    index('grocery_items_store_id_idx').on(t.storeId),
    check('grocery_items_name_not_blank', sql`btrim(${t.name}) <> ''`),
    check('grocery_items_quantity_non_negative', sql`${t.quantity} >= 0`),
  ],
).enableRLS()

export type MealPlanEntry = typeof mealPlanEntries.$inferSelect
export type NewMealPlanEntry = typeof mealPlanEntries.$inferInsert
export type InventoryItem = typeof inventoryItems.$inferSelect
export type NewInventoryItem = typeof inventoryItems.$inferInsert
export type Store = typeof stores.$inferSelect
export type NewStore = typeof stores.$inferInsert
export type GroceryItem = typeof groceryItems.$inferSelect
export type NewGroceryItem = typeof groceryItems.$inferInsert
