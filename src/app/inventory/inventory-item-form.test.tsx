import {cleanup, render, screen} from '@testing-library/react'
import {afterEach, describe, expect, it, vi} from 'vitest'

import {emptyInventoryForm, type InventoryFormState} from '@/lib/inventory'

import {InventoryItemForm} from './inventory-item-form'

afterEach(cleanup)

const noopAction = vi.fn(async (state: InventoryFormState) => state)

describe('InventoryItemForm', () => {
  it('labels every field and defaults the date added', () => {
    render(
      <InventoryItemForm
        action={noopAction}
        initialValues={emptyInventoryForm('2026-12-08')}
        submitLabel="Add item"
      />,
    )
    for (const label of [
      'Name',
      'Quantity',
      'Unit (optional)',
      'Storage location',
      'Date added',
      'Expiration date (optional)',
    ]) {
      expect(screen.getByLabelText(label)).toBeDefined()
    }
    expect(screen.getByLabelText<HTMLInputElement>('Date added').value).toBe('2026-12-08')
    expect(screen.getByLabelText<HTMLSelectElement>('Storage location').value).toBe('fridge')
    const options = screen.getAllByRole('option').map((option) => option.textContent)
    expect(options).toEqual(['Fridge', 'Freezer', 'Pantry', 'Counter'])
    expect(screen.getByRole('button', {name: 'Add item'})).toBeDefined()
  })

  it('shows saved values when editing', () => {
    render(
      <InventoryItemForm
        action={noopAction}
        initialValues={{
          name: 'Peas',
          quantity: '2',
          unit: 'bags',
          location: 'freezer',
          dateAdded: '2026-12-01',
          expirationDate: '2027-03-01',
        }}
        submitLabel="Save changes"
      />,
    )
    expect(screen.getByLabelText<HTMLInputElement>('Name').value).toBe('Peas')
    expect(screen.getByLabelText<HTMLSelectElement>('Storage location').value).toBe('freezer')
    expect(screen.getByLabelText<HTMLInputElement>('Expiration date (optional)').value).toBe(
      '2027-03-01',
    )
  })
})
