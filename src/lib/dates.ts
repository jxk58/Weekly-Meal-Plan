/**
 * Calendar-date helpers. Dates are plain `YYYY-MM-DD` strings (no time, no time zone) so a
 * meal planned for "Tuesday" never shifts a day because of server vs. browser time zones.
 * Weeks run Monday through Sunday.
 */

export type IsoDate = string

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

const toUtc = (day: IsoDate): Date => {
  return new Date(`${day}T00:00:00Z`)
}

const fromUtc = (date: Date): IsoDate => {
  return date.toISOString().slice(0, 10)
}

/**
 * Return the value if it is a real calendar date in `YYYY-MM-DD` form, otherwise null. Only years
 * 0001 to 9998 count: Postgres `date` has no year zero, and a week in late 9999 runs into year
 * 10000, which doesn't fit `YYYY-MM-DD`.
 */
export const parseIsoDate = (value: string): IsoDate | null => {
  if (!ISO_DATE.test(value) || value.startsWith('0000') || value.startsWith('9999')) return null
  const date = toUtc(value)
  if (Number.isNaN(date.getTime()) || fromUtc(date) !== value) return null
  return value
}

export const addDays = (day: IsoDate, days: number): IsoDate => {
  const date = toUtc(day)
  date.setUTCDate(date.getUTCDate() + days)
  return fromUtc(date)
}

/** Monday of the week containing `day`. */
export const weekStart = (day: IsoDate): IsoDate => {
  const offsetFromMonday = (toUtc(day).getUTCDay() + 6) % 7
  return addDays(day, -offsetFromMonday)
}

/** The seven dates (Monday to Sunday) of the week containing `day`. */
export const weekDates = (day: IsoDate): IsoDate[] => {
  const start = weekStart(day)
  return Array.from({length: 7}, (_, offset) => addDays(start, offset))
}

/** Today's calendar date in the given IANA time zone (e.g. "America/Los_Angeles"). */
export const todayIn = (timeZone: string, now: Date = new Date()): IsoDate => {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export const formatDate = (day: IsoDate, options: Intl.DateTimeFormatOptions): string => {
  return new Intl.DateTimeFormat('en-US', {...options, timeZone: 'UTC'}).format(toUtc(day))
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export const daysBetween = (from: IsoDate, to: IsoDate): number => {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / 86_400_000)
}
