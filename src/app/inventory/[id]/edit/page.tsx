import type {Metadata} from 'next'
import {notFound} from 'next/navigation'
import {Suspense} from 'react'
import {z} from 'zod'

import {Empty} from '@/components/card'
import {toInventoryFormValues} from '@/lib/inventory'
import {getInventoryItem} from '@/server/services/inventory'

import {updateInventoryItemAction} from '../../actions'
import {InventoryItemForm} from '../../inventory-item-form'

export const metadata: Metadata = {title: 'Edit inventory item'}

type EditItemFormProps = {params: PageProps<'/inventory/[id]/edit'>['params']}

const EditItemForm: React.FC<EditItemFormProps> = async ({params}) => {
  const {id} = await params
  const item = z.uuid().safeParse(id).success ? await getInventoryItem(id) : null
  if (!item) notFound()

  return (
    <InventoryItemForm
      action={updateInventoryItemAction.bind(null, item.id)}
      initialValues={toInventoryFormValues(item)}
      submitLabel="Save changes"
    />
  )
}

const EditInventoryItemPage: React.FC<PageProps<'/inventory/[id]/edit'>> = ({params}) => {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-3xl font-bold">Edit inventory item</h1>
      <Suspense fallback={<Empty>Loading…</Empty>}>
        <EditItemForm params={params} />
      </Suspense>
    </div>
  )
}

export default EditInventoryItemPage
