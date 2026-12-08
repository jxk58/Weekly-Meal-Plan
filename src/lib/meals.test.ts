import {describe, expect, it} from 'vitest'

import {groupBySlot, MEAL_NAME_MAX_LENGTH, mealInputSchema, slotKey} from './meals'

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
