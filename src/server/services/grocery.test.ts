// @vitest-environment node
import {sql} from 'drizzle-orm'
import {drizzle} from 'drizzle-orm/postgres-js'
import {migrate} from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import {afterAll, afterEach, beforeAll, describe, expect, it, vi} from 'vitest'

import * as schema from '@/server/db/schema'
import {groceryItems, stores} from '@/server/db/schema'

vi.mock('server-only', () => ({}))

// DB-backed: runs against a real Postgres when TEST_DATABASE_URL is set (CI sets it).
const testDatabaseUrl = process.env.TEST_DATABASE_URL

type GroceryService = typeof import('./grocery')

const item = (storeId: string, name: string, extra: Partial<schema.NewGroceryItem> = {}) => {
  return {name, quantity: null, unit: null, notes: null, storeId, ...extra}
}

describe.skipIf(!testDatabaseUrl)('grocery service', () => {
  let client: postgres.Sql
  let db: ReturnType<typeof drizzle<typeof schema>>
  let service: GroceryService
  let costcoId: string
  let traderJoesId: string

  beforeAll(async () => {
    client = postgres(testDatabaseUrl!, {max: 1, prepare: false, onnotice: () => {}})
    db = drizzle(client, {schema, casing: 'snake_case'})
    await migrate(db, {migrationsFolder: 'drizzle'})
    const seeded = await db.select().from(stores)
    costcoId = seeded.find((store) => store.name === 'Costco')!.id
    traderJoesId = seeded.find((store) => store.name === "Trader Joe's")!.id

    vi.resetModules()
    vi.stubEnv('DATABASE_URL', testDatabaseUrl)
    service = await import('./grocery')
  })

  afterEach(async () => {
    await db.delete(groceryItems)
    await db.delete(stores).where(sql`${stores.name} not in ('Costco', 'Trader Joe''s')`)
    await db.update(stores).set({active: true})
  })

  afterAll(async () => {
    vi.unstubAllEnvs()
    await client?.end()
  })

  it('adds an item to a store and lists it under that store', async () => {
    await expect(
      service.addGroceryItem(item(costcoId, 'Eggs', {quantity: '24', unit: 'ct'})),
    ).resolves.toEqual({ok: true})

    const groups = await service.getGroceryList()
    expect(groups).toHaveLength(1)
    expect(groups[0]!.store.name).toBe('Costco')
    expect(groups[0]!.items).toMatchObject([
      {name: 'Eggs', quantity: '24.000', unit: 'ct', purchased: false},
    ])
  })

  it('groups items by store, in store name order, leaving out stores with no items', async () => {
    await service.addGroceryItem(item(traderJoesId, 'Salsa'))
    await service.addGroceryItem(item(costcoId, 'Rice'))
    await service.addGroceryItem(item(traderJoesId, 'Dumplings'))
    const [aldi] = await db.insert(stores).values({name: 'aldi'}).returning()
    await db.insert(stores).values({name: 'Empty Mart'})
    await service.addGroceryItem(item(aldi!.id, 'Chips'))

    const groups = await service.getGroceryList()
    expect(groups.map((g) => [g.store.name, g.items.map((i) => i.name)])).toEqual([
      ['aldi', ['Chips']],
      ['Costco', ['Rice']],
      ["Trader Joe's", ['Salsa', 'Dumplings']],
    ])
  })

  it('checks off an item, moves it below the unpurchased ones, and can uncheck it', async () => {
    await service.addGroceryItem(item(costcoId, 'Milk'))
    await service.addGroceryItem(item(costcoId, 'Bread'))
    const milk = (await service.getGroceryList())[0]!.items[0]!

    await service.setGroceryItemPurchased(milk.id, true)
    let items = (await service.getGroceryList())[0]!.items
    expect(items.map((i) => [i.name, i.purchased])).toEqual([
      ['Bread', false],
      ['Milk', true],
    ])

    await service.setGroceryItemPurchased(milk.id, false)
    items = (await service.getGroceryList())[0]!.items
    expect(items.map((i) => [i.name, i.purchased])).toEqual([
      ['Milk', false],
      ['Bread', false],
    ])
  })

  it('edits an item, including its quantity and store', async () => {
    await service.addGroceryItem(item(costcoId, 'Apples', {quantity: '3'}))
    const apples = (await service.getGroceryList())[0]!.items[0]!

    await expect(
      service.updateGroceryItem(apples.id, {
        name: 'Honeycrisp apples',
        quantity: '1.5',
        unit: 'lb',
        storeId: traderJoesId,
        notes: 'ripe',
      }),
    ).resolves.toEqual({ok: true})

    expect(await service.getGroceryItem(apples.id)).toMatchObject({
      name: 'Honeycrisp apples',
      quantity: '1.500',
      unit: 'lb',
      storeId: traderJoesId,
      notes: 'ripe',
    })
  })

  it('reports an edit to an item that no longer exists', async () => {
    const result = await service.updateGroceryItem('00000000-0000-4000-8000-000000000000', {
      ...item(costcoId, 'Ghost'),
    })
    expect(result).toEqual({
      ok: false,
      field: 'form',
      message: 'This item is no longer on the list',
    })
  })

  it('removes an item', async () => {
    await service.addGroceryItem(item(costcoId, 'Butter'))
    const butter = (await service.getGroceryList())[0]!.items[0]!
    await service.deleteGroceryItem(butter.id)
    await expect(service.getGroceryList()).resolves.toEqual([])
  })

  it('clears purchased items but keeps the ones still to buy', async () => {
    await service.addGroceryItem(item(costcoId, 'Coffee'))
    await service.addGroceryItem(item(traderJoesId, 'Tea'))
    const coffee = (await service.getGroceryList())[0]!.items[0]!
    await service.setGroceryItemPurchased(coffee.id, true)

    await service.clearPurchasedGroceryItems()

    const groups = await service.getGroceryList()
    expect(groups.flatMap((g) => g.items.map((i) => i.name))).toEqual(['Tea'])
  })

  describe('stores', () => {
    it('refuses to add an item to an inactive store', async () => {
      await service.setStoreActive(costcoId, false)
      await expect(service.addGroceryItem(item(costcoId, 'Eggs'))).resolves.toEqual({
        ok: false,
        field: 'storeId',
        message: 'Choose an active store',
      })
    })

    it('keeps items under a deactivated store, and lets them be edited there', async () => {
      await service.addGroceryItem(item(costcoId, 'Eggs'))
      await service.setStoreActive(costcoId, false)

      const [group] = await service.getGroceryList()
      expect(group).toMatchObject({store: {name: 'Costco', active: false}})
      const eggs = group!.items[0]!

      await expect(
        service.updateGroceryItem(eggs.id, item(costcoId, 'Eggs', {quantity: '12'})),
      ).resolves.toEqual({ok: true})
      await service.setStoreActive(traderJoesId, false)
      await expect(
        service.updateGroceryItem(eggs.id, item(traderJoesId, 'Eggs')),
      ).resolves.toMatchObject({ok: false, field: 'storeId'})
    })

    it('offers active stores in forms, plus the current store when it is inactive', async () => {
      await service.setStoreActive(costcoId, false)
      expect((await service.listSelectableStores()).map((s) => s.name)).toEqual(["Trader Joe's"])
      expect((await service.listSelectableStores(costcoId)).map((s) => s.name)).toEqual([
        'Costco',
        "Trader Joe's",
      ])
    })

    it('adds a store and rejects a name that differs only by case', async () => {
      await expect(service.addStore({name: 'Safeway'})).resolves.toEqual({ok: true})
      await expect(service.addStore({name: 'SAFEWAY'})).resolves.toEqual({
        ok: false,
        field: 'name',
        message: 'Safeway is already a store',
      })
      expect((await service.listStores()).map((s) => s.name)).toEqual([
        'Costco',
        'Safeway',
        "Trader Joe's",
      ])
    })

    it('points to reactivating when the name belongs to an inactive store', async () => {
      await service.setStoreActive(costcoId, false)
      await expect(service.addStore({name: 'costco'})).resolves.toEqual({
        ok: false,
        field: 'name',
        message: 'Costco is already a store but inactive. Reactivate it instead',
      })
    })
  })
})
