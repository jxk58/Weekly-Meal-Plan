import type {Metadata} from 'next'
import Link from 'next/link'
import {Suspense} from 'react'

import {Card, Empty} from '@/components/card'
import {labelFor, STORAGE_LOCATIONS} from '@/lib/domain'
import {
  expirationLabel,
  expirationStatus,
  formatDateAdded,
  formatQuantity,
  groupByLocation,
  type InventoryView,
  inventoryHref,
  parseInventoryView,
} from '@/lib/inventory'
import type {InventoryItem} from '@/server/db/schema'
import {listInventoryItems} from '@/server/services/inventory'
import {getToday} from '@/server/time'

import {deleteInventoryItemAction} from './actions'
import {ConfirmSubmitButton} from './confirm-submit-button'

export const metadata: Metadata = {title: 'Inventory'}

const pillClass = (active: boolean): string => {
  return active
    ? 'rounded-full bg-accent px-3 py-1 text-surface no-underline'
    : 'rounded-full border border-border px-3 py-1 text-foreground no-underline hover:border-accent'
}

type ViewControlsProps = {view: InventoryView}

const ViewControls: React.FC<ViewControlsProps> = ({view}) => {
  const locations = [null, ...STORAGE_LOCATIONS]
  return (
    <div className="space-y-2">
      <nav aria-label="Storage location" className="flex flex-wrap gap-2">
        {locations.map((location) => {
          const active = view.location === location
          return (
            <Link
              key={location ?? 'all'}
              href={inventoryHref({...view, location})}
              aria-current={active ? 'page' : undefined}
              className={pillClass(active)}
            >
              {location ? labelFor(location) : 'All'}
            </Link>
          )
        })}
      </nav>
      <nav aria-label="Sort" className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">Sort by</span>
        {(['expiration', 'name'] as const).map((sort) => {
          const active = view.sort === sort
          return (
            <Link
              key={sort}
              href={inventoryHref({...view, sort})}
              aria-current={active ? 'page' : undefined}
              className={pillClass(active)}
            >
              {sort === 'expiration' ? 'Expiration date' : 'Name'}
            </Link>
          )
        })}
      </nav>
    </div>
  )
}

const STATUS_CLASS = {
  expired: 'font-semibold text-danger',
  expiring: 'font-semibold text-warning',
  fresh: 'text-muted',
  none: 'text-muted',
} as const

type InventoryRowProps = {item: InventoryItem; today: string}

const InventoryRow: React.FC<InventoryRowProps> = ({item, today}) => {
  const status = expirationStatus(item.expirationDate, today)
  const amount = [formatQuantity(item.quantity), item.unit].filter(Boolean).join(' ')
  return (
    <li
      data-status={status}
      className="flex flex-col gap-1 py-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
    >
      <div className="min-w-0">
        <p className="font-medium break-words">
          {item.name} <span className="font-normal text-muted">· {amount}</span>
        </p>
        <p className="text-sm">
          <span className={STATUS_CLASS[status]}>
            {status === 'expired' || status === 'expiring' ? '⚠ ' : null}
            {expirationLabel(item.expirationDate, today)}
          </span>
          <span className="text-muted"> · {formatDateAdded(item.dateAdded, today)}</span>
        </p>
      </div>
      <div className="flex items-center gap-3 text-sm">
        <Link href={`/inventory/${item.id}/edit`} aria-label={`Edit ${item.name}`}>
          Edit
        </Link>
        <form action={deleteInventoryItemAction}>
          <input type="hidden" name="id" value={item.id} />
          <ConfirmSubmitButton
            confirmMessage={`Remove ${item.name} from inventory?`}
            aria-label={`Remove ${item.name}`}
            className="cursor-pointer text-danger hover:underline"
          >
            Remove
          </ConfirmSubmitButton>
        </form>
      </div>
    </li>
  )
}

type InventoryListProps = {searchParams: PageProps<'/inventory'>['searchParams']}

const InventoryList: React.FC<InventoryListProps> = async ({searchParams}) => {
  const view = parseInventoryView(await searchParams)
  const today = await getToday()
  const items = await listInventoryItems(view)
  const groups = groupByLocation(items, view.location ? [view.location] : STORAGE_LOCATIONS)

  return (
    <>
      <ViewControls view={view} />
      {groups.map(({location, items}) => (
        <Card
          key={location}
          title={
            <>
              {labelFor(location)} <span className="font-normal text-muted">({items.length})</span>
            </>
          }
        >
          {items.length === 0 ? (
            <Empty>No items.</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {items.map((item) => (
                <InventoryRow key={item.id} item={item} today={today} />
              ))}
            </ul>
          )}
        </Card>
      ))}
    </>
  )
}

const InventoryPage: React.FC<PageProps<'/inventory'>> = ({searchParams}) => {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-3xl font-bold">Inventory</h1>
        <Link
          href="/inventory/new"
          className="rounded-lg bg-accent px-4 py-2 font-semibold text-surface no-underline"
        >
          Add item
        </Link>
      </div>
      <Suspense fallback={<Empty>Loading inventory…</Empty>}>
        <InventoryList searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

export default InventoryPage
