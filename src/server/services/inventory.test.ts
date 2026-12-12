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

const TODAY = '2026-12-12'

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
      TODAY,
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
    await expect(service.updateInventoryItem(missing, item(), TODAY)).resolves.toBeNull()
  })

  it('deletes an item, and reports false the second time', async () => {
    const created = await service.createInventoryItem(item())
    await expect(service.deleteInventoryItem(created.id)).resolves.toBe(true)
    await expect(service.getInventoryItem(created.id)).resolves.toBeNull()
    await expect(service.deleteInventoryItem(created.id)).resolves.toBe(false)
  })

  it('treats an id that is not a UUID as not found', async () => {
    await expect(service.getInventoryItem('not-a-uuid')).resolves.toBeNull()
    await expect(service.updateInventoryItem('not-a-uuid', item(), TODAY)).resolves.toBeNull()
    await expect(service.deleteInventoryItem('not-a-uuid')).resolves.toBe(false)
  })

  it('records the day an item moves to another location, and only then (D-020)', async () => {
    const created = await service.createInventoryItem(item({dateAdded: '2026-11-01'}))
    expect(created.locationChangedOn).toBeNull()
    expect(created.previousLocation).toBeNull()

    const sameLocation = await service.updateInventoryItem(created.id, item({quantity: '2'}), TODAY)
    expect(sameLocation!.locationChangedOn).toBeNull()
    expect(sameLocation!.previousLocation).toBeNull()

    const moved = await service.updateInventoryItem(
      created.id,
      item({location: 'freezer'}),
      '2026-12-01',
    )
    expect(moved).toMatchObject({locationChangedOn: '2026-12-01', previousLocation: 'fridge'})

    const edited = await service.updateInventoryItem(
      created.id,
      item({location: 'freezer', quantity: '3'}),
      '2026-12-05',
    )
    expect(edited).toMatchObject({locationChangedOn: '2026-12-01', previousLocation: 'fridge'})

    const movedBack = await service.updateInventoryItem(created.id, item(), TODAY)
    expect(movedBack).toMatchObject({locationChangedOn: TODAY, previousLocation: 'freezer'})
  })

  describe('listItemsNeedingAttention', () => {
    it('lists expired, expiring and long-in-fridge items, most urgent first', async () => {
      await service.createInventoryItem(item({name: 'Fresh milk', expirationDate: '2026-12-20'}))
      await service.createInventoryItem(item({name: 'Yogurt', expirationDate: '2026-12-15'}))
      await service.createInventoryItem(item({name: 'Old cream', expirationDate: '2026-12-10'}))
      await service.createInventoryItem(
        item({name: 'Leftover soup', expirationDate: null, dateAdded: '2026-11-28'}),
      )
      await service.createInventoryItem(
        item({name: 'New pickles', expirationDate: null, dateAdded: '2026-12-01'}),
      )
      await service.createInventoryItem(
        item({
          name: 'Pantry rice',
          location: 'pantry',
          expirationDate: null,
          dateAdded: '2026-01-01',
        }),
      )

      const rows = await service.listItemsNeedingAttention(TODAY)
      expect(names(rows)).toEqual(['Old cream', 'Yogurt', 'Leftover soup'])
    })

    it('restarts the fridge clock when an item moves in from the freezer, and warns at a week', async () => {
      const soup = await service.createInventoryItem(
        item({name: 'Soup', location: 'freezer', expirationDate: null, dateAdded: '2026-10-01'}),
      )
      await service.updateInventoryItem(soup.id, item({name: 'Soup', expirationDate: null}), TODAY)
      expect(await service.listItemsNeedingAttention(TODAY)).toEqual([])
      // Out of the freezer, it gets a warning after a week rather than two.
      expect(await service.listItemsNeedingAttention('2026-12-18')).toEqual([])
      expect(names(await service.listItemsNeedingAttention('2026-12-19'))).toEqual(['Soup'])
    })
  })
})
