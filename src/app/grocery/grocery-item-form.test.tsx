import {cleanup, render, screen} from '@testing-library/react'
import {afterEach, describe, expect, it, vi} from 'vitest'

import {GroceryItemForm} from './grocery-item-form'
import {PurchasedToggle} from './purchased-toggle'

vi.mock('./actions', () => ({
  addGroceryItemAction: vi.fn(),
  updateGroceryItemAction: vi.fn(),
}))

afterEach(cleanup)

const STORES = [
  {id: 'c', name: 'Costco', active: true},
  {id: 't', name: "Trader Joe's", active: false},
]

describe('GroceryItemForm', () => {
  it('labels every field and offers the stores', () => {
    render(<GroceryItemForm stores={STORES} />)
    for (const label of ['Item', 'Quantity', 'Unit', 'Store', 'Notes']) {
      expect(screen.getByLabelText(label)).toBeDefined()
    }
    const options = screen.getAllByRole('option').map((option) => option.textContent)
    expect(options).toEqual(['Choose…', 'Costco', "Trader Joe's (inactive)"])
    expect(screen.getByRole('button', {name: 'Add'})).toBeDefined()
  })

  it('fills in the item being edited', () => {
    render(
      <GroceryItemForm
        stores={STORES}
        item={{id: 'i', name: 'Eggs', quantity: '12', unit: 'ct', storeId: 't', notes: 'brown'}}
      />,
    )
    expect(screen.getByLabelText<HTMLInputElement>('Item').value).toBe('Eggs')
    expect(screen.getByLabelText<HTMLInputElement>('Quantity').value).toBe('12')
    expect(screen.getByLabelText<HTMLSelectElement>('Store').value).toBe('t')
    expect(screen.getByRole('button', {name: 'Save'})).toBeDefined()
    expect(screen.getByRole('link', {name: 'Cancel'}).getAttribute('href')).toBe('/grocery')
  })

  it('asks for a store first when there are none', () => {
    render(<GroceryItemForm stores={[]} />)
    expect(screen.getByText(/There are no active stores/)).toBeDefined()
    expect(screen.getByRole('link', {name: 'Settings'}).getAttribute('href')).toBe('/settings')
    expect(screen.queryByRole('button', {name: 'Add'})).toBeNull()
  })
})

describe('PurchasedToggle', () => {
  it('shows whether the item is purchased', () => {
    render(
      <form>
        <PurchasedToggle name="Milk" purchased={false} />
        <PurchasedToggle name="Bread" purchased />
      </form>,
    )
    expect(
      screen.getByRole('checkbox', {name: 'Milk purchased'}).getAttribute('aria-checked'),
    ).toBe('false')
    expect(
      screen.getByRole('checkbox', {name: 'Bread purchased'}).getAttribute('aria-checked'),
    ).toBe('true')
  })
})
