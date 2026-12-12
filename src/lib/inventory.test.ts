import {describe, expect, it} from 'vitest'

import {
  emptyInventoryForm,
  expirationLabel,
  expirationStatus,
  formatQuantity,
  type AlertFields,
  fridgeAgeLabel,
  groupByLocation,
  inLocationSince,
  inventoryAlert,
  type InventoryFormValues,
  isThawed,
  inventoryHref,
  parseInventoryForm,
  parseInventoryView,
  isLongInFridge,
  itemsNeedingAttention,
  readInventoryForm,
  statusLabel,
  toInventoryFormValues,
} from './inventory'

const TODAY = '2026-12-08'

const validForm = (overrides: Partial<InventoryFormValues> = {}): InventoryFormValues => ({
  name: 'Milk',
  quantity: '1',
  unit: 'gal',
  location: 'fridge',
  dateAdded: TODAY,
  expirationDate: '2026-12-15',
  ...overrides,
})

const errorsFor = (overrides: Partial<InventoryFormValues>) => {
  const result = parseInventoryForm(validForm(overrides))
  if (result.success) throw new Error('expected validation to fail')
  return result.errors
}

describe('parseInventoryForm', () => {
  it('accepts a complete item and trims text', () => {
    const result = parseInventoryForm(validForm({name: '  Milk ', unit: ' gal '}))
    expect(result).toEqual({
      success: true,
      data: {
        name: 'Milk',
        quantity: '1',
        unit: 'gal',
        location: 'fridge',
        dateAdded: TODAY,
        expirationDate: '2026-12-15',
      },
    })
  })

  it('accepts an item without an expiration date or unit (PRD §4.2)', () => {
    const result = parseInventoryForm(validForm({expirationDate: '', unit: '  '}))
    expect(result).toMatchObject({success: true, data: {expirationDate: null, unit: null}})
  })

  it.each(['0', '2', '1.5', '0.125', '.5', '1234567.123'])('accepts quantity %s', (quantity) => {
    expect(parseInventoryForm(validForm({quantity})).success).toBe(true)
  })

  it('rejects a negative quantity with its own message', () => {
    expect(errorsFor({quantity: '-1'}).quantity).toEqual(["Quantity can't be negative."])
  })

  it.each(['', 'abc', '1.2345', '12345678', '1e3', '1,5'])('rejects quantity %j', (quantity) => {
    expect(errorsFor({quantity}).quantity).toHaveLength(1)
  })

  it('requires a name that is not just spaces', () => {
    expect(errorsFor({name: '   '}).name).toEqual(['Enter a name.'])
  })

  it('only accepts the four storage locations', () => {
    expect(errorsFor({location: 'garage'}).location).toEqual(['Choose a storage location.'])
  })

  it('rejects dates that are not real calendar dates', () => {
    const errors = errorsFor({dateAdded: '', expirationDate: '2026-02-30'})
    expect(errors.dateAdded).toHaveLength(1)
    expect(errors.expirationDate).toEqual(['Enter a valid expiration date or leave it blank.'])
  })
})

describe('readInventoryForm', () => {
  it('reads every field as a string, defaulting missing ones to empty', () => {
    const formData = new FormData()
    formData.set('name', 'Eggs')
    formData.set('quantity', '12')
    expect(readInventoryForm(formData)).toEqual({
      name: 'Eggs',
      quantity: '12',
      unit: '',
      location: '',
      dateAdded: '',
      expirationDate: '',
    })
  })
})

describe('emptyInventoryForm', () => {
  it('defaults the date added to today', () => {
    expect(emptyInventoryForm(TODAY)).toMatchObject({dateAdded: TODAY, expirationDate: ''})
  })
})

describe('formatQuantity', () => {
  it.each([
    ['1.500', '1.5'],
    ['2.000', '2'],
    ['0.000', '0'],
    ['0.125', '0.125'],
    ['12', '12'],
  ])('formats %s as %s', (input, expected) => {
    expect(formatQuantity(input)).toBe(expected)
  })
})

describe('expirationStatus', () => {
  it.each([
    [null, 'none'],
    ['2026-12-07', 'expired'],
    ['2026-12-08', 'expiring'],
    ['2026-12-11', 'expiring'],
    ['2026-12-12', 'fresh'],
  ] as const)('treats %s as %s', (expirationDate, status) => {
    expect(expirationStatus(expirationDate, TODAY)).toBe(status)
  })
})

describe('expirationLabel', () => {
  it.each([
    [null, 'No expiration date'],
    ['2026-12-01', 'Expired Dec 1'],
    ['2026-12-07', 'Expired yesterday'],
    ['2026-12-08', 'Expires today'],
    ['2026-12-09', 'Expires tomorrow'],
    ['2026-12-11', 'Expires in 3 days'],
    ['2026-12-20', 'Expires Dec 20'],
    ['2027-01-05', 'Expires Jan 5, 2027'],
  ] as const)('labels %s as %j', (expirationDate, label) => {
    expect(expirationLabel(expirationDate, TODAY)).toBe(label)
  })
})

describe('parseInventoryView', () => {
  it('defaults to all locations sorted by expiration date', () => {
    expect(parseInventoryView({})).toEqual({location: null, sort: 'expiration'})
  })

  it('reads a known location and sort', () => {
    expect(parseInventoryView({location: 'freezer', sort: 'name'})).toEqual({
      location: 'freezer',
      sort: 'name',
    })
  })

  it('ignores unknown values and uses the first of repeated params', () => {
    expect(parseInventoryView({location: 'garage', sort: 'price'})).toEqual({
      location: null,
      sort: 'expiration',
    })
    expect(parseInventoryView({location: ['pantry', 'fridge']}).location).toBe('pantry')
  })
})

describe('inventoryHref', () => {
  it('leaves defaults out of the query string', () => {
    expect(inventoryHref({location: null, sort: 'expiration'})).toBe('/inventory')
    expect(inventoryHref({location: 'counter', sort: 'name'})).toBe(
      '/inventory?location=counter&sort=name',
    )
  })

  it('round-trips through parseInventoryView', () => {
    const view = {location: 'pantry', sort: 'name'} as const
    const query = Object.fromEntries(new URL(inventoryHref(view), 'http://x').searchParams)
    expect(parseInventoryView(query)).toEqual(view)
  })
})

describe('groupByLocation', () => {
  it('groups in fridge, freezer, pantry, counter order and keeps item order', () => {
    const items = [
      {name: 'Rice', location: 'pantry'},
      {name: 'Milk', location: 'fridge'},
      {name: 'Eggs', location: 'fridge'},
    ] as const
    expect(groupByLocation([...items])).toEqual([
      {location: 'fridge', items: [items[1], items[2]]},
      {location: 'freezer', items: []},
      {location: 'pantry', items: [items[0]]},
      {location: 'counter', items: []},
    ])
  })

  it('can limit the groups to one location', () => {
    expect(groupByLocation([], ['freezer'])).toEqual([{location: 'freezer', items: []}])
  })
})

describe('toInventoryFormValues', () => {
  it('turns a saved item into form strings', () => {
    expect(
      toInventoryFormValues({
        name: 'Rice',
        quantity: '2.500',
        unit: null,
        location: 'pantry',
        dateAdded: TODAY,
        expirationDate: null,
      }),
    ).toEqual({
      name: 'Rice',
      quantity: '2.5',
      unit: '',
      location: 'pantry',
      dateAdded: TODAY,
      expirationDate: '',
    })
  })
})

describe('parseInventoryForm quantity limits', () => {
  it('explains which limit a quantity breaks', () => {
    expect(errorsFor({quantity: '12345678'}).quantity).toEqual([
      'Quantity must be less than 10,000,000.',
    ])
    expect(errorsFor({quantity: '1.2345'}).quantity).toEqual(['Use at most 3 decimal places.'])
    expect(errorsFor({quantity: 'abc'}).quantity).toEqual(['Enter a number like 2 or 1.5.'])
  })

  it('ignores leading zeros when counting digits', () => {
    expect(parseInventoryForm(validForm({quantity: '00000001.5'})).success).toBe(true)
  })
})

describe('parseInventoryForm dates', () => {
  it('accepts stock that had already expired when it was added', () => {
    expect(parseInventoryForm(validForm({expirationDate: '2026-12-01'})).success).toBe(true)
  })

  it('rejects years outside 1900 to 2999 with a field error', () => {
    const errors = errorsFor({dateAdded: '0000-01-01', expirationDate: '3000-01-01'})
    expect(errors.dateAdded).toHaveLength(1)
    expect(errors.expirationDate).toHaveLength(1)
  })
})

const stored = (overrides: Partial<AlertFields> = {}): AlertFields => ({
  location: 'fridge',
  dateAdded: '2026-11-24',
  expirationDate: null,
  locationChangedOn: null,
  previousLocation: null,
  ...overrides,
})

describe('inLocationSince', () => {
  it('is the date added until the item moves', () => {
    expect(inLocationSince(stored())).toBe('2026-11-24')
    expect(inLocationSince(stored({locationChangedOn: '2026-12-01'}))).toBe('2026-12-01')
  })

  it('uses a date added that is later than the move', () => {
    expect(inLocationSince(stored({locationChangedOn: '2026-11-01'}))).toBe('2026-11-24')
  })
})

describe('isLongInFridge (D-020)', () => {
  it('flags an undated fridge item after 14 days, not 13', () => {
    expect(isLongInFridge(stored(), TODAY)).toBe(true) // 14 days
    expect(isLongInFridge(stored({dateAdded: '2026-11-25'}), TODAY)).toBe(false) // 13 days
  })

  it('ignores items with an expiration date or outside the fridge', () => {
    expect(isLongInFridge(stored({expirationDate: '2027-01-01'}), TODAY)).toBe(false)
    expect(isLongInFridge(stored({location: 'freezer'}), TODAY)).toBe(false)
    expect(isLongInFridge(stored({location: 'pantry'}), TODAY)).toBe(false)
  })

  it('counts from the day the item moved into the fridge', () => {
    expect(isLongInFridge(stored({locationChangedOn: '2026-12-01'}), TODAY)).toBe(false)
  })
})

describe('items moved from the freezer to the fridge (D-020)', () => {
  const thawed = (movedOn: string) =>
    stored({dateAdded: '2026-10-01', locationChangedOn: movedOn, previousLocation: 'freezer'})

  it('warns after 7 days instead of 14', () => {
    expect(isLongInFridge(thawed('2026-12-01'), TODAY)).toBe(true) // 7 days
    expect(isLongInFridge(thawed('2026-12-02'), TODAY)).toBe(false) // 6 days
    expect(fridgeAgeLabel(thawed('2026-12-01'), TODAY)).toBe(
      'Out of the freezer 7 days, no expiration date',
    )
  })

  it('keeps 14 days for items that came from elsewhere or were added again after the move', () => {
    const fromPantry = stored({
      dateAdded: '2026-10-01',
      locationChangedOn: '2026-12-01',
      previousLocation: 'pantry',
    })
    expect(isThawed(fromPantry)).toBe(false)
    expect(isLongInFridge(fromPantry, TODAY)).toBe(false)
    const readded = stored({
      dateAdded: '2026-12-01',
      locationChangedOn: '2026-11-01',
      previousLocation: 'freezer',
    })
    expect(isThawed(readded)).toBe(false)
    expect(isLongInFridge(readded, TODAY)).toBe(false)
  })
})

describe('inventoryAlert and statusLabel', () => {
  it('prefers the expiration status and falls back to the fridge age', () => {
    expect(inventoryAlert(stored({expirationDate: '2026-12-07'}), TODAY)).toBe('expired')
    expect(inventoryAlert(stored({expirationDate: '2026-12-10'}), TODAY)).toBe('expiring')
    expect(inventoryAlert(stored(), TODAY)).toBe('longInFridge')
    expect(inventoryAlert(stored({dateAdded: TODAY}), TODAY)).toBeNull()
  })

  it('labels a long-in-fridge item with its age', () => {
    expect(fridgeAgeLabel(stored(), TODAY)).toBe('In the fridge 14 days, no expiration date')
    expect(statusLabel(stored(), TODAY)).toBe('In the fridge 14 days, no expiration date')
    expect(statusLabel(stored({dateAdded: TODAY}), TODAY)).toBe('No expiration date')
    expect(statusLabel(stored({expirationDate: '2026-12-09'}), TODAY)).toBe('Expires tomorrow')
  })
})

describe('itemsNeedingAttention', () => {
  it('keeps flagged items, expired first, then expiring, then longest in the fridge', () => {
    const items = [
      {name: 'fresh', ...stored({expirationDate: '2026-12-20'})},
      {name: 'soup', ...stored({dateAdded: '2026-11-20'})},
      {name: 'yogurt', ...stored({expirationDate: '2026-12-10'})},
      {name: 'Butter', ...stored({expirationDate: '2026-12-01'})},
      {name: 'apple', ...stored({expirationDate: '2026-12-01'})},
      {name: 'rice', ...stored()},
      {name: 'pickles', ...stored({dateAdded: '2026-12-01'})},
    ]
    expect(itemsNeedingAttention(items, TODAY).map((item) => item.name)).toEqual([
      'apple',
      'Butter',
      'yogurt',
      'soup',
      'rice',
    ])
  })
})
