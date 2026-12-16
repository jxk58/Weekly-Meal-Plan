import type {Metadata} from 'next'
import {connection} from 'next/server'
import {Suspense} from 'react'

import {setStoreActiveAction} from '@/app/settings/actions'
import {StoreForm} from '@/app/settings/store-form'
import {Card, Empty} from '@/components/card'
import {SECONDARY_BUTTON_CLASS} from '@/components/form-parts'
import {ThemeSetting} from '@/components/theme-setting'
import {listStores} from '@/server/services/grocery'

export const metadata: Metadata = {title: 'Settings'}

const SettingsPage: React.FC = () => {
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">Settings</h1>
      <Card title="Appearance">
        <p className="mb-3 text-sm text-muted">
          Choose light or dark colors, or match your device&apos;s setting. This applies to this
          device only.
        </p>
        <ThemeSetting />
      </Card>
      <Suspense fallback={<Empty>Loading stores…</Empty>}>
        <StoresCard />
      </Suspense>
    </div>
  )
}

/**
 * Configurable stores (PRD §4.3): add one, or retire it without losing its grocery items
 * (D-009). They change rarely, so they live here rather than on the grocery list (D-016).
 */
const StoresCard: React.FC = async () => {
  await connection() // Fresh on every request, never prerendered.
  const stores = await listStores()

  return (
    <Card title="Stores">
      <p className="mb-2 text-sm text-muted">
        Grocery items are grouped by these stores. A deactivated store keeps its items but
        can&apos;t take new ones.
      </p>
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

export default SettingsPage
