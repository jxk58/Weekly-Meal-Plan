// @vitest-environment node
import {drizzle} from 'drizzle-orm/postgres-js'
import {migrate} from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import {afterAll, afterEach, beforeAll, describe, expect, it, vi} from 'vitest'

import type {InventoryItemInput} from '@/lib/inventory'
import {inventoryItems} from '@/server/db/schema'

vi.mock('server-only', () => ({}))

// DB-backed: runs against a real Postgres when TEST_DATABASE_URL is set (CI sets it).
const testDatabaseUrl = process.env.TEST_DATABASE_URL

type InventoryService = typeof import('./inventory')

const item = (overrides: Partial<InventoryItemInput> = {}): InventoryItemInput => ({
  name: 'Milk',
  quantity: '1',
  unit: 'gal',
  location: 'fridge',
  dateAdded: '2026-12-08',
  expirationDate: '2026-12-15',
  ...overrides,
})

describe.skipIf(!testDatabaseUrl)('inventory service', () => {
  const client = postgres(testDatabaseUrl ?? 'postgres://unused', {max: 1, onnotice: () => {}})
  const db = drizzle(client, {casing: 'snake_case'})
  let service: InventoryService

  beforeAll(async () => {
    await migrate(db, {migrationsFolder: 'drizzle'})
    vi.stubEnv('DATABASE_URL', testDatabaseUrl)
    vi.resetModules()
    service = await import('./inventory')
  })

  afterEach(async () => {
    await db.delete(inventoryItems)
  })

  afterAll(async () => {
    vi.unstubAllEnvs()
    await client.end()
  })

  const names = (rows: {name: string}[]) => rows.map((row) => row.name)

  it('creates an item and reads it back with every field', async () => {
    const created = await service.createInventoryItem(item({quantity: '1.5'}))
    const fetched = await service.getInventoryItem(created.id)
    expect(fetched).toMatchObject({
      name: 'Milk',
      quantity: '1.500',
      unit: 'gal',
      location: 'fridge',
      dateAdded: '2026-12-08',
      expirationDate: '2026-12-15',
    })
  })

  it('keeps items without an expiration date or unit (PRD §4.2)', async () => {
    const created = await service.createInventoryItem(item({expirationDate: null, unit: null}))
    expect(await service.getInventoryItem(created.id)).toMatchObject({
      expirationDate: null,
      unit: null,
    })
  })

  it('keeps items with the same name as separate batches (D-008)', async () => {
    await service.createInventoryItem(item({expirationDate: '2026-12-10'}))
    await service.createInventoryItem(item({expirationDate: '2026-12-20'}))
    const rows = await service.listInventoryItems({location: null, sort: 'expiration'})
    expect(rows.map((row) => row.expirationDate)).toEqual(['2026-12-10', '2026-12-20'])
  })

  it('sorts by expiration date, soonest first, with undated items last', async () => {
    await service.createInventoryItem(item({name: 'Rice', expirationDate: null}))
    await service.createInventoryItem(item({name: 'Yogurt', expirationDate: '2026-12-20'}))
    await service.createInventoryItem(item({name: 'Spinach', expirationDate: '2026-12-09'}))
    await service.createInventoryItem(item({name: 'Beans', expirationDate: null}))
    const rows = await service.listInventoryItems({location: null, sort: 'expiration'})
    expect(names(rows)).toEqual(['Spinach', 'Yogurt', 'Beans', 'Rice'])
  })

  it('sorts by name ignoring case when asked', async () => {
    await service.createInventoryItem(item({name: 'yogurt'}))
    await service.createInventoryItem(item({name: 'Apples'}))
    await service.createInventoryItem(item({name: 'bread'}))
    const rows = await service.listInventoryItems({location: null, sort: 'name'})
    expect(names(rows)).toEqual(['Apples', 'bread', 'yogurt'])
  })

  it('filters by storage location', async () => {
    await service.createInventoryItem(item({name: 'Peas', location: 'freezer'}))
    await service.createInventoryItem(item({name: 'Milk', location: 'fridge'}))
    const rows = await service.listInventoryItems({location: 'freezer', sort: 'expiration'})
    expect(names(rows)).toEqual(['Peas'])
  })

  it('persists a quantity and location change', async () => {
    const created = await service.createInventoryItem(item())
    const updated = await service.updateInventoryItem(
      created.id,
      item({quantity: '0.5', location: 'freezer', expirationDate: null}),
    )
    expect(updated).toMatchObject({quantity: '0.500', location: 'freezer', expirationDate: null})
    expect(await service.getInventoryItem(created.id)).toMatchObject({
      quantity: '0.500',
      location: 'freezer',
    })
    expect(updated!.updatedAt.getTime()).toBeGreaterThanOrEqual(created.updatedAt.getTime())
  })

  it('returns null when updating an item that is gone', async () => {
    const missing = '00000000-0000-4000-8000-000000000000'
    await expect(service.updateInventoryItem(missing, item())).resolves.toBeNull()
  })

  it('deletes an item, and reports false the second time', async () => {
    const created = await service.createInventoryItem(item())
    await expect(service.deleteInventoryItem(created.id)).resolves.toBe(true)
    await expect(service.getInventoryItem(created.id)).resolves.toBeNull()
    await expect(service.deleteInventoryItem(created.id)).resolves.toBe(false)
  })

  it('treats an id that is not a UUID as not found', async () => {
    await expect(service.getInventoryItem('not-a-uuid')).resolves.toBeNull()
    await expect(service.updateInventoryItem('not-a-uuid', item())).resolves.toBeNull()
    await expect(service.deleteInventoryItem('not-a-uuid')).resolves.toBe(false)
  })
})
