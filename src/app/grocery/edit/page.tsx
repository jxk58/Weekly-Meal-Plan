import type {Metadata} from 'next'
import {notFound} from 'next/navigation'
import {connection} from 'next/server'
import {Suspense} from 'react'

import {GroceryItemForm} from '@/app/grocery/grocery-item-form'
import {Card, Empty} from '@/components/card'
import {formatQuantity, idSchema} from '@/lib/grocery'
import {getGroceryItem, listSelectableStores} from '@/server/services/grocery'

export const metadata: Metadata = {title: 'Edit grocery item'}

const EditGroceryItemPage: React.FC<PageProps<'/grocery/edit'>> = ({searchParams}) => {
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">Edit grocery item</h1>
      <Suspense fallback={<Empty>Loading item…</Empty>}>
        <EditGroceryItem searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

type EditGroceryItemProps = {
  searchParams: PageProps<'/grocery/edit'>['searchParams']
}

const EditGroceryItem: React.FC<EditGroceryItemProps> = async ({searchParams}) => {
  const parsed = idSchema.safeParse(await searchParams)
  if (!parsed.success) notFound()
  await connection()
  const item = await getGroceryItem(parsed.data.id)
  if (!item) notFound()
  const stores = await listSelectableStores(item.storeId)

  return (
    <Card>
      <GroceryItemForm
        stores={stores}
        item={{
          id: item.id,
          name: item.name,
          quantity: item.quantity === null ? '' : formatQuantity(item.quantity),
          unit: item.unit ?? '',
          storeId: item.storeId,
          notes: item.notes ?? '',
        }}
      />
    </Card>
  )
}

export default EditGroceryItemPage
