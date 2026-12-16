import {describe, expect, it} from 'vitest'

import {
  groupBySlot,
  MEAL_NAME_MAX_LENGTH,
  mealInputSchema,
  mealListQuerySchema,
  mealSlotEndsAt,
  slotKey,
  weekColumns,
  withSlotEnds,
} from './meals'

const valid = {date: '2026-12-08', mealType: 'dinner', mealName: 'Tacos', notes: ''}

describe('mealInputSchema', () => {
  it('accepts a meal and turns blank notes into null', () => {
    expect(mealInputSchema.parse(valid)).toEqual({
      date: '2026-12-08',
      mealType: 'dinner',
      mealName: 'Tacos',
      notes: null,
    })
  })

  it('treats missing notes as null and trims text', () => {
    expect(mealInputSchema.parse({...valid, notes: undefined, mealName: '  Soup  '})).toMatchObject(
      {
        mealName: 'Soup',
        notes: null,
      },
    )
    expect(mealInputSchema.parse({...valid, notes: '  double batch \n'}).notes).toBe('double batch')
  })

  it('turns line breaks in a meal name into single spaces', () => {
    expect(
      mealInputSchema.parse({...valid, mealName: 'Chicken\r\n  tacos\nwith salsa'}).mealName,
    ).toBe('Chicken tacos with salsa')
  })

  it.each([
    ['a blank meal name', {mealName: '   '}, 'mealName'],
    ['a missing meal name', {mealName: undefined}, 'mealName'],
    ['a too-long meal name', {mealName: 'x'.repeat(MEAL_NAME_MAX_LENGTH + 1)}, 'mealName'],
    ['an unknown meal type', {mealType: 'brunch'}, 'mealType'],
    ['an impossible date', {date: '2026-02-30'}, 'date'],
    ['a date with a time', {date: '2026-12-08T10:00'}, 'date'],
    ['year zero, which Postgres rejects', {date: '0000-01-01'}, 'date'],
  ])('rejects %s', (_label, change, field) => {
    const result = mealInputSchema.safeParse({...valid, ...change})
    expect(result.success).toBe(false)
    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual([field])
  })
})

describe('weekColumns', () => {
  const days = ['2030-01-07', '2030-01-08', '2030-01-09']

  it('shares the width equally when no day is open', () => {
    expect(weekColumns(days, null)).toBe(
      'minmax(8.5rem, 1fr) minmax(8.5rem, 1fr) minmax(8.5rem, 1fr)',
    )
  })

  it('widens the open day to 2.6 shares and narrows the others', () => {
    expect(weekColumns(days, '2030-01-08')).toBe(
      'minmax(7rem, 1fr) minmax(min(24rem, calc(100vw - 3rem)), 2.6fr) minmax(7rem, 1fr)',
    )
  })
})

describe('groupBySlot', () => {
  it('groups by date and meal type, keeping the order within a slot', () => {
    const meals = [
      {id: 'a', date: '2026-12-08', mealType: 'dinner' as const},
      {id: 'b', date: '2026-12-08', mealType: 'lunch' as const},
      {id: 'c', date: '2026-12-08', mealType: 'dinner' as const},
      {id: 'd', date: '2026-12-09', mealType: 'dinner' as const},
    ]
    const slots = groupBySlot(meals)
    expect(slots.get(slotKey('2026-12-08', 'dinner'))?.map((m) => m.id)).toEqual(['a', 'c'])
    expect(slots.get(slotKey('2026-12-08', 'lunch'))?.map((m) => m.id)).toEqual(['b'])
    expect(slots.get(slotKey('2026-12-09', 'dinner'))?.map((m) => m.id)).toEqual(['d'])
    expect(slots.get(slotKey('2026-12-09', 'lunch'))).toBeUndefined()
  })
})

describe('mealSlotEndsAt', () => {
  it('ends breakfast at 10:30, lunch at 14:30 and dinner at 21:00 local time', () => {
    const zone = 'America/Los_Angeles' // UTC-8 in December
    expect(mealSlotEndsAt('2026-12-14', 'breakfast', zone)).toBe(Date.parse('2026-12-14T18:30:00Z'))
    expect(mealSlotEndsAt('2026-12-14', 'lunch', zone)).toBe(Date.parse('2026-12-14T22:30:00Z'))
    expect(mealSlotEndsAt('2026-12-14', 'dinner', zone)).toBe(Date.parse('2026-12-15T05:00:00Z'))
  })
})

describe('withSlotEnds', () => {
  it('adds the instant each meal slot ends, keeping the order', () => {
    const meals = [
      {date: '2026-12-14', mealType: 'dinner' as const, mealName: 'Tacos'},
      {date: '2026-12-14', mealType: 'breakfast' as const, mealName: 'Oats'},
      {date: '2026-12-15', mealType: 'lunch' as const, mealName: 'Soup'},
    ]
    expect(withSlotEnds(meals, 'UTC')).toEqual([
      {...meals[0], endsAt: Date.parse('2026-12-14T21:00:00Z')},
      {...meals[1], endsAt: Date.parse('2026-12-14T10:30:00Z')},
      {...meals[2], endsAt: Date.parse('2026-12-15T14:30:00Z')},
    ])
  })
})

describe('mealListQuerySchema', () => {
  it('defaults to 7 days from today', () => {
    expect(mealListQuerySchema.parse({})).toEqual({days: 7})
  })

  it('reads from, days and tz from query strings', () => {
    expect(mealListQuerySchema.parse({from: '2026-12-14', days: '8', tz: 'UTC'})).toEqual({
      from: '2026-12-14',
      days: 8,
      tz: 'UTC',
    })
  })

  it('rejects a bad date and a day count out of range', () => {
    const result = mealListQuerySchema.safeParse({from: '2026-02-30', days: '32'})
    expect(result.success).toBe(false)
    expect(result.error?.issues.map((issue) => issue.path[0]).sort()).toEqual(['days', 'from'])
    expect(mealListQuerySchema.safeParse({days: '1.5'}).success).toBe(false)
    expect(mealListQuerySchema.safeParse({days: '0'}).success).toBe(false)
  })
})
