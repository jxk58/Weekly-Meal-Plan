import Link from 'next/link'

import {Empty} from '@/components/card'
import {ItemStatus} from '@/components/item-status'
import type {IsoDate} from '@/lib/dates'
import {labelFor} from '@/lib/domain'
import {type AlertFields, inventoryAlert, statusLabel} from '@/lib/inventory'

type ExpiringItem = AlertFields & {id: string; name: string}

type ExpiringSoonListProps = {items: ExpiringItem[]; today: IsoDate}

/** The dashboard's "Expiring soon" items (PRD §4.4), already filtered and sorted. */
export const ExpiringSoonList: React.FC<ExpiringSoonListProps> = ({items, today}) => {
  if (items.length === 0) return <Empty>Nothing expiring soon.</Empty>
  return (
    <ul aria-label="Items to use soon" className="divide-y divide-border">
      {items.map((item) => (
        <li
          key={item.id}
          className="flex flex-col py-2 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
        >
          <p className="min-w-0 break-words">
            <Link href={`/inventory/${item.id}/edit`} className="font-medium">
              {item.name}
            </Link>{' '}
            <span className="text-sm text-muted">· {labelFor(item.location)}</span>
          </p>
          <p className="text-sm">
            <ItemStatus alert={inventoryAlert(item, today)} label={statusLabel(item, today)} />
          </p>
        </li>
      ))}
    </ul>
  )
}
