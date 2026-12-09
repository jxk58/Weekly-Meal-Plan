import type {Metadata} from 'next'
import {Suspense} from 'react'

import {Empty} from '@/components/card'
import {emptyInventoryForm} from '@/lib/inventory'
import {getToday} from '@/server/time'

import {createInventoryItemAction} from '../actions'
import {InventoryItemForm} from '../inventory-item-form'

export const metadata: Metadata = {title: 'Add inventory item'}

/** The date added defaults to today in the browser's time zone, so render it per request. */
const NewItemForm: React.FC = async () => {
  const today = await getToday()
  return (
    <InventoryItemForm
      action={createInventoryItemAction}
      initialValues={emptyInventoryForm(today)}
      submitLabel="Add item"
    />
  )
}

const NewInventoryItemPage: React.FC = () => {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-3xl font-bold">Add inventory item</h1>
      <Suspense fallback={<Empty>Loading…</Empty>}>
        <NewItemForm />
      </Suspense>
    </div>
  )
}

export default NewInventoryItemPage
