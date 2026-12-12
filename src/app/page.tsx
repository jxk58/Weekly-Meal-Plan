import Link from 'next/link'
import {Suspense} from 'react'

import {Card, Empty} from '@/components/card'

import {ExpiringSoonItems} from './expiring-soon-card'

const DashboardPage: React.FC = () => {
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">This week</h1>

      <Card title="Meal plan">
        <Empty>
          No meals planned yet. <Link href="/meals">Plan this week</Link>
        </Empty>
      </Card>

      <Card title="Expiring soon">
        <Suspense fallback={<Empty>Loading…</Empty>}>
          <ExpiringSoonItems />
        </Suspense>
        <p className="mt-2 text-sm">
          <Link href="/inventory">View inventory</Link>
        </p>
      </Card>

      <Card title="Grocery list">
        <Empty>
          Your grocery list is empty. <Link href="/grocery">Open grocery list</Link>
        </Empty>
      </Card>
    </div>
  )
}

export default DashboardPage
