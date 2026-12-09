import type {Metadata} from 'next'
import Link from 'next/link'
import {connection} from 'next/server'
import {Suspense} from 'react'

import {
  clearPurchasedAction,
  deleteGroceryItemAction,
  setPurchasedAction,
} from '@/app/grocery/actions'
import {GroceryItemForm} from '@/app/grocery/grocery-item-form'
import {SECONDARY_BUTTON_CLASS} from '@/components/form-parts'
import {PurchasedToggle} from '@/app/grocery/purchased-toggle'
import {Card, Empty} from '@/components/card'
import {formatAmount, hasPurchasedItems} from '@/lib/grocery'
import type {GroceryItem} from '@/server/db/schema'
import {getGroceryList, listSelectableStores, type StoreGroup} from '@/server/services/grocery'

export const metadata: Metadata = {title: 'Groceries'}

const GroceryPage: React.FC = () => {
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">Groceries</h1>
      <Suspense fallback={<Empty>Loading grocery list…</Empty>}>
        <GroceryList />
      </Suspense>
    </div>
  )
}

const GroceryList: React.FC = async () => {
  await connection() // The list must be fresh on every request, never prerendered.
  const [groups, activeStores] = await Promise.all([getGroceryList(), listSelectableStores()])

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

export default GroceryPage
