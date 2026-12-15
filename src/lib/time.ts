/**
 * The browser reports its IANA time zone in a cookie (see `TimezoneCookie`), and the server
 * uses it to decide what "today" is (D-006). Pure helpers shared by both sides.
 */

export const TIMEZONE_COOKIE = 'tz'

/** One year. The cookie is rewritten on every page load, so this only bounds idle devices. */
export const TIMEZONE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

// IANA names use letters, digits, "/", "_", "+" and "-" (e.g. "Etc/GMT+5"), and offset zones
// such as "+05:30" add ":". All are valid cookie characters, so the value is stored as is,
// without URL encoding.
const ZONE_SHAPE = /^[A-Za-z0-9_+\-/:]{1,64}$/

/** True if `zone` is an IANA time zone name this runtime's `Intl` understands. */
export const isValidTimezone = (zone: string): boolean => {
  if (!ZONE_SHAPE.test(zone)) return false
  try {
    new Intl.DateTimeFormat('en-US', {timeZone: zone})
    return true
  } catch {
    return false
  }
}

/** The cookie's zone if it is valid, otherwise `fallback`. */
export const resolveTimezone = (cookieValue: string | undefined, fallback: string): string => {
  return cookieValue !== undefined && isValidTimezone(cookieValue) ? cookieValue : fallback
}

const offsetFormatters = new Map<string, Intl.DateTimeFormat>()

/** Milliseconds that `timeZone`'s wall clock is ahead of UTC at the instant `epochMs`. */
const zoneOffsetMs = (epochMs: number, timeZone: string): number => {
  let formatter = offsetFormatters.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    })
    offsetFormatters.set(timeZone, formatter)
  }
  const parts: Record<string, number> = {}
  for (const {type, value} of formatter.formatToParts(epochMs)) parts[type] = Number(value)
  const wallClock = Date.UTC(
    parts.year!,
    parts.month! - 1,
    parts.day!,
    parts.hour!,
    parts.minute!,
    parts.second!,
  )
  return wallClock - (epochMs - (epochMs % 1000))
}

/**
 * The instant (epoch milliseconds) when the wall clock in `timeZone` shows `hour:minute` on the
 * calendar date `day` (`YYYY-MM-DD`). A time skipped by a daylight saving change resolves to the
 * same clock time in the offset before the change.
 */
export const zonedTimeToEpochMs = (
  day: string,
  hour: number,
  minute: number,
  timeZone: string,
): number => {
  const [year, month, date] = day.split('-').map(Number)
  const asUtc = Date.UTC(year!, month! - 1, date!, hour, minute)
  const firstGuess = asUtc - zoneOffsetMs(asUtc, timeZone)
  return asUtc - zoneOffsetMs(firstGuess, timeZone)
}
