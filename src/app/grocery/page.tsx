import type {Metadata} from 'next'
import Link from 'next/link'
import {connection} from 'next/server'
import {Suspense} from 'react'

import {
  clearPurchasedAction,
  deleteGroceryItemAction,
  setPurchasedAction,
  setStoreActiveAction,
} from '@/app/grocery/actions'
import {GroceryItemForm} from '@/app/grocery/grocery-item-form'
import {StoreForm} from '@/app/grocery/store-form'
import {SECONDARY_BUTTON_CLASS} from '@/app/grocery/form-parts'
import {PurchasedToggle} from '@/app/grocery/purchased-toggle'
import {Card, Empty} from '@/components/card'
import {formatAmount, hasPurchasedItems} from '@/lib/grocery'
import type {GroceryItem, Store} from '@/server/db/schema'
import {
  getGroceryList,
  listSelectableStores,
  listStores,
  type StoreGroup,
} from '@/server/services/grocery'

export const metadata: Metadata = {title: 'Grocery'}

const GroceryPage: React.FC = () => {
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">Grocery list</h1>
      <Suspense fallback={<Empty>Loading grocery list…</Empty>}>
        <GroceryList />
      </Suspense>
    </div>
  )
}

const GroceryList: React.FC = async () => {
  await connection() // The list must be fresh on every request, never prerendered.
  const [groups, activeStores, allStores] = await Promise.all([
    getGroceryList(),
    listSelectableStores(),
    listStores(),
  ])

  return (
    <>
      <Card title="Add an item">
        <GroceryItemForm stores={activeStores} />
      </Card>

      {groups.length === 0 ? (
        <Card>
          <Empty>Your grocery list is empty.</Empty>
        </Card>
      ) : (
        groups.map((group) => <StoreSection key={group.store.id} group={group} />)
      )}

      {hasPurchasedItems(groups) ? (
        <form action={clearPurchasedAction} className="flex justify-end">
          <button type="submit" className={SECONDARY_BUTTON_CLASS}>
            Clear purchased items
          </button>
        </form>
      ) : null}

      <StoresCard stores={allStores} />
    </>
  )
}

type StoreSectionProps = {
  group: StoreGroup
}

const StoreSection: React.FC<StoreSectionProps> = ({group: {store, items}}) => {
  const remaining = items.filter((item) => !item.purchased).length
  return (
    <Card
      title={
        <>
          {store.name}
          {store.active ? null : <span className="font-normal text-muted"> (inactive)</span>}{' '}
          <span className="text-sm font-normal text-muted">{remaining} to buy</span>
        </>
      }
    >
      <ul className="divide-y divide-border">
        {items.map((item) => (
          <GroceryRow key={item.id} item={item} />
        ))}
      </ul>
    </Card>
  )
}

type GroceryRowProps = {
  item: GroceryItem
}

const GroceryRow: React.FC<GroceryRowProps> = ({item}) => {
  const amount = formatAmount(item.quantity, item.unit)
  return (
    <li className="flex items-center gap-3 py-2">
      <form action={setPurchasedAction} className="flex">
        <input type="hidden" name="id" value={item.id} />
        <input type="hidden" name="purchased" value={item.purchased ? 'false' : 'true'} />
        <PurchasedToggle name={item.name} purchased={item.purchased} />
      </form>
      <div className={item.purchased ? 'min-w-0 flex-1 text-muted line-through' : 'min-w-0 flex-1'}>
        <p className="break-words">
          <span className="font-medium">{item.name}</span>
          {amount ? <span className="text-muted"> · {amount}</span> : null}
        </p>
        {item.notes ? <p className="text-sm break-words text-muted">{item.notes}</p> : null}
      </div>
      <Link
        href={`/grocery/edit?id=${item.id}`}
        aria-label={`Edit ${item.name}`}
        className={SECONDARY_BUTTON_CLASS}
      >
        Edit
      </Link>
      <form action={deleteGroceryItemAction}>
        <input type="hidden" name="id" value={item.id} />
        <button type="submit" aria-label={`Remove ${item.name}`} className={SECONDARY_BUTTON_CLASS}>
          Remove
        </button>
      </form>
    </li>
  )
}

type StoresCardProps = {
  stores: Store[]
}

/** Configurable stores (PRD §4.3): add one, or retire it without losing its items (D-009). */
const StoresCard: React.FC<StoresCardProps> = ({stores}) => {
  return (
    <Card title="Stores">
      <ul className="mb-3 divide-y divide-border">
        {stores.map((store) => (
          <li key={store.id} className="flex items-center justify-between gap-3 py-2">
            <span className={store.active ? undefined : 'text-muted'}>
              {store.name}
              {store.active ? null : ' (inactive)'}
            </span>
            <form action={setStoreActiveAction}>
              <input type="hidden" name="id" value={store.id} />
              <input type="hidden" name="active" value={store.active ? 'false' : 'true'} />
              <button
                type="submit"
                aria-label={`${store.active ? 'Deactivate' : 'Reactivate'} ${store.name}`}
                className={SECONDARY_BUTTON_CLASS}
              >
                {store.active ? 'Deactivate' : 'Reactivate'}
              </button>
            </form>
          </li>
        ))}
      </ul>
      <StoreForm />
    </Card>
  )
}

export default GroceryPage
