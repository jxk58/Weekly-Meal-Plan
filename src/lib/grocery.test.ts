import {describe, expect, it} from 'vitest'

import {
  formatAmount,
  formatQuantity,
  groceryItemInputSchema,
  groupByStore,
  hasPurchasedItems,
  setPurchasedSchema,
  storeInputSchema,
} from './grocery'

const STORE_ID = '0b9f9f3e-8f5c-4a37-9a51-2f0f6f1d2c3b'

const validInput = {name: 'Bananas', quantity: '', unit: '', storeId: STORE_ID, notes: ''}

const errorsFor = (input: Record<string, unknown>) => {
  const result = groceryItemInputSchema.safeParse(input)
  if (result.success) return {}
  const errors: Record<string, string[]> = {}
  for (const issue of result.error.issues) {
    const key = String(issue.path[0])
    errors[key] = [...(errors[key] ?? []), issue.message]
  }
  return errors
}

describe('groceryItemInputSchema', () => {
  it('accepts an item with only a name and a store, turning empty fields into null', () => {
    expect(groceryItemInputSchema.parse(validInput)).toEqual({
      name: 'Bananas',
      quantity: null,
      unit: null,
      storeId: STORE_ID,
      notes: null,
    })
  })

  it('trims text and keeps the quantity as an exact decimal string', () => {
    const parsed = groceryItemInputSchema.parse({
      ...validInput,
      name: '  Oat milk ',
      quantity: ' 1.5 ',
      unit: ' gal ',
      notes: ' the big one ',
    })
    expect(parsed).toMatchObject({
      name: 'Oat milk',
      quantity: '1.5',
      unit: 'gal',
      notes: 'the big one',
    })
  })

  it.each(['0', '12', '0.125', '.5', '3.', '9999999.999', '00000001'])(
    'accepts the quantity %s',
    (quantity) => {
      expect(errorsFor({...validInput, quantity})).toEqual({})
    },
  )

  it.each([
    ['-1', 'Enter a number of 0 or more, like 2 or 1.5'],
    ['two', 'Enter a number of 0 or more, like 2 or 1.5'],
    ['1,5', 'Enter a number of 0 or more, like 2 or 1.5'],
    ['1e3', 'Enter a number of 0 or more, like 2 or 1.5'],
    ['1.2345', 'Use at most 3 decimal places'],
    ['10000000', 'Enter a number below 10,000,000'],
    ['10000000.5', 'Enter a number below 10,000,000'],
    ['9999999.9995', 'Use at most 3 decimal places'],
  ])('rejects the quantity %s', (quantity, message) => {
    expect(errorsFor({...validInput, quantity})).toEqual({quantity: [message]})
  })

  it('requires a name that is not blank', () => {
    expect(errorsFor({...validInput, name: '   '})).toEqual({name: ['Enter a name']})
  })

  it('requires a store', () => {
    expect(errorsFor({...validInput, storeId: ''})).toEqual({storeId: ['Choose a store']})
  })

  it('limits the length of text fields', () => {
    expect(errorsFor({...validInput, unit: 'x'.repeat(31)})).toEqual({
      unit: ['Use 30 characters or fewer'],
    })
  })
})

describe('setPurchasedSchema', () => {
  it('reads the purchased flag from form text', () => {
    expect(setPurchasedSchema.parse({id: STORE_ID, purchased: 'true'}).purchased).toBe(true)
    expect(setPurchasedSchema.parse({id: STORE_ID, purchased: 'false'}).purchased).toBe(false)
    expect(setPurchasedSchema.safeParse({id: STORE_ID, purchased: 'yes'}).success).toBe(false)
  })
})

describe('storeInputSchema', () => {
  it('trims the name and rejects a blank one', () => {
    expect(storeInputSchema.parse({name: ' Safeway '})).toEqual({name: 'Safeway'})
    expect(storeInputSchema.safeParse({name: ' '}).success).toBe(false)
  })
})

describe('formatQuantity', () => {
  it.each([
    ['1.500', '1.5'],
    ['2.000', '2'],
    ['0.125', '0.125'],
    ['100', '100'],
    ['0.000', '0'],
  ])('formats %s as %s', (quantity, expected) => {
    expect(formatQuantity(quantity)).toBe(expected)
  })
})

describe('formatAmount', () => {
  it('joins the quantity and unit, skipping missing parts', () => {
    expect(formatAmount('2.000', 'lb')).toBe('2 lb')
    expect(formatAmount('3.000', null)).toBe('3')
    expect(formatAmount(null, 'bag')).toBe('bag')
    expect(formatAmount(null, null)).toBe('')
  })
})

describe('groupByStore', () => {
  it('makes one group per store, in row order, without empty stores', () => {
    const costco = {id: 'c', name: 'Costco'}
    const tj = {id: 't', name: "Trader Joe's"}
    const groups = groupByStore([
      {store: costco, item: 'eggs'},
      {store: costco, item: 'rice'},
      {store: tj, item: 'salsa'},
    ])
    expect(groups).toEqual([
      {store: costco, items: ['eggs', 'rice']},
      {store: tj, items: ['salsa']},
    ])
  })

  it('returns no groups for an empty list', () => {
    expect(groupByStore([])).toEqual([])
  })
})

describe('hasPurchasedItems', () => {
  it('is true only when some item is purchased', () => {
    expect(hasPurchasedItems([{items: [{purchased: false}]}])).toBe(false)
    expect(hasPurchasedItems([{items: [{purchased: false}]}, {items: [{purchased: true}]}])).toBe(
      true,
    )
  })
})
