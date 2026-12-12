import {listItemsNeedingAttention} from '@/server/services/inventory'
import {getToday} from '@/server/time'

import {ExpiringSoonList} from './expiring-soon-list'

/** Loads the dashboard's expiring items for today in the browser's time zone (D-006). */
export const ExpiringSoonItems: React.FC = async () => {
  const today = await getToday()
  const items = await listItemsNeedingAttention(today)
  return <ExpiringSoonList items={items} today={today} />
}
