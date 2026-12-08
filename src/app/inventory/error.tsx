'use client'

import {useEffect} from 'react'

import {Card} from '@/components/card'

type InventoryErrorProps = {error: unknown; retry: () => void}

const InventoryError: React.FC<InventoryErrorProps> = ({error, retry}) => {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <Card title="Something went wrong">
      <p className="mb-3 text-muted">
        Your inventory couldn&apos;t be loaded or saved. Try again in a moment. If you were saving a
        change, check the list afterwards to see whether it went through.
      </p>
      <button
        type="button"
        onClick={() => retry()}
        className="rounded-lg border border-border px-4 py-2 font-semibold"
      >
        Try again
      </button>
    </Card>
  )
}

export default InventoryError
