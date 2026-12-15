import {describe, expect, it} from 'vitest'

import {
  groupBySlot,
  MEAL_NAME_MAX_LENGTH,
  mealInputSchema,
  mealListQuerySchema,
  mealSlotEndsAt,
  slotKey,
  upcomingMeals,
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

describe('upcomingMeals', () => {
  const zone = 'UTC'
  const meals = [
    {date: '2026-12-14', mealType: 'breakfast' as const, mealName: 'Oats'},
    {date: '2026-12-14', mealType: 'lunch' as const, mealName: 'Soup'},
    {date: '2026-12-14', mealType: 'dinner' as const, mealName: 'Tacos'},
    {date: '2026-12-15', mealType: 'breakfast' as const, mealName: 'Eggs'},
  ]
  const names = (at: string) => upcomingMeals(meals, Date.parse(at), zone).map((m) => m.mealName)

  it('keeps a meal until its slot ends, so the current meal is still next', () => {
    expect(names('2026-12-14T07:00:00Z')).toEqual(['Oats', 'Soup', 'Tacos', 'Eggs'])
    expect(names('2026-12-14T12:00:00Z')).toEqual(['Soup', 'Tacos', 'Eggs'])
    expect(names('2026-12-14T14:30:00Z')).toEqual(['Tacos', 'Eggs'])
    expect(names('2026-12-14T22:00:00Z')).toEqual(['Eggs'])
  })

  it('adds the instant each meal ends', () => {
    expect(upcomingMeals(meals, Date.parse('2026-12-14T22:00:00Z'), zone)).toEqual([
      {...meals[3], endsAt: Date.parse('2026-12-15T10:30:00Z')},
    ])
  })
})

describe('mealListQuerySchema', () => {
  it('defaults to 7 days from today, with past meals included', () => {
    expect(mealListQuerySchema.parse({})).toEqual({days: 7, upcoming: false})
  })

  it('reads from, days, upcoming and tz from query strings', () => {
    expect(
      mealListQuerySchema.parse({from: '2026-12-14', days: '8', upcoming: 'true', tz: 'UTC'}),
    ).toEqual({from: '2026-12-14', days: 8, upcoming: true, tz: 'UTC'})
  })

  it('rejects a bad date, a day count out of range and a non-boolean upcoming', () => {
    const result = mealListQuerySchema.safeParse({from: '2026-02-30', days: '32', upcoming: 'yes'})
    expect(result.success).toBe(false)
    expect(result.error?.issues.map((issue) => issue.path[0]).sort()).toEqual([
      'days',
      'from',
      'upcoming',
    ])
    expect(mealListQuerySchema.safeParse({days: '1.5'}).success).toBe(false)
    expect(mealListQuerySchema.safeParse({days: '0'}).success).toBe(false)
  })
})
