import {drizzle} from 'drizzle-orm/postgres-js'
import {migrate} from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'

/** Run `work` with a short-lived connection to the e2e database. */
export const withDatabase = async <T>(work: (sql: postgres.Sql) => Promise<T>): Promise<T> => {
  const sql = postgres(process.env.E2E_DATABASE_URL!, {max: 1, onnotice: () => {}})
  try {
    return await work(sql)
  } finally {
    await sql.end()
  }
}

export const migrateDatabase = () =>
  withDatabase((sql) => migrate(drizzle(sql), {migrationsFolder: 'drizzle'}))

export const clearMeals = () => withDatabase((sql) => sql`delete from meal_plan_entries`)

export const clearInventory = () => withDatabase((sql) => sql`delete from inventory_items`)
