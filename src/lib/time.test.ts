import {describe, expect, it} from 'vitest'

import {isValidTimezone, resolveTimezone, zonedTimeToEpochMs} from './time'

describe('isValidTimezone', () => {
  it('accepts IANA zone names', () => {
    expect(isValidTimezone('UTC')).toBe(true)
    expect(isValidTimezone('America/Los_Angeles')).toBe(true)
    expect(isValidTimezone('America/Argentina/Buenos_Aires')).toBe(true)
    expect(isValidTimezone('Etc/GMT+5')).toBe(true)
    expect(isValidTimezone('+05:30')).toBe(true)
  })

  it('rejects unknown zones, empty values and unexpected characters', () => {
    expect(isValidTimezone('')).toBe(false)
    expect(isValidTimezone('Mars/Olympus_Mons')).toBe(false)
    expect(isValidTimezone('America/Los Angeles')).toBe(false)
    expect(isValidTimezone('UTC;path=/')).toBe(false)
    expect(isValidTimezone(`America/${'x'.repeat(100)}`)).toBe(false)
  })
})

describe('resolveTimezone', () => {
  it("uses the cookie's zone when it is valid", () => {
    expect(resolveTimezone('Asia/Tokyo', 'UTC')).toBe('Asia/Tokyo')
  })

  it('falls back when the cookie is missing or invalid', () => {
    expect(resolveTimezone(undefined, 'America/New_York')).toBe('America/New_York')
    expect(resolveTimezone('not-a-zone', 'America/New_York')).toBe('America/New_York')
  })
})

describe('zonedTimeToEpochMs', () => {
  it('turns a wall-clock time in a zone into an instant', () => {
    expect(zonedTimeToEpochMs('2026-12-14', 21, 0, 'UTC')).toBe(Date.parse('2026-12-14T21:00:00Z'))
    expect(zonedTimeToEpochMs('2026-12-14', 21, 0, 'America/Los_Angeles')).toBe(
      Date.parse('2026-12-15T05:00:00Z'),
    )
    expect(zonedTimeToEpochMs('2026-12-14', 10, 30, 'Asia/Kolkata')).toBe(
      Date.parse('2026-12-14T05:00:00Z'),
    )
  })

  it('uses the offset in force on that day, across daylight saving changes', () => {
    // US daylight saving time starts 2026-03-08 and ends 2026-11-01.
    expect(zonedTimeToEpochMs('2026-03-07', 14, 30, 'America/New_York')).toBe(
      Date.parse('2026-03-07T19:30:00Z'),
    )
    expect(zonedTimeToEpochMs('2026-03-08', 14, 30, 'America/New_York')).toBe(
      Date.parse('2026-03-08T18:30:00Z'),
    )
    expect(zonedTimeToEpochMs('2026-11-01', 10, 30, 'America/New_York')).toBe(
      Date.parse('2026-11-01T15:30:00Z'),
    )
  })
})
