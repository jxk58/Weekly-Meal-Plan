/**
 * Inventory rules that don't need the database (PRD §4.2): form validation, expiration status,
 * list filters and display formatting. Shared by Server Actions, services and the UI.
 */
import {z} from 'zod'

import {addDays, daysBetween, formatDate, type IsoDate, parseIsoDate} from '@/lib/dates'
import {STORAGE_LOCATIONS, type StorageLocation} from '@/lib/domain'

/** Items expiring within this many days of today count as "expiring soon" (D-015). */
export const EXPIRING_SOON_DAYS = 3

/**
 * Fridge items without an expiration date get a warning once they have been in the fridge this
 * many days (D-020).
 */
export const FRIDGE_WARNING_DAYS = 14

/** The same warning, sooner, for items that moved into the fridge from the freezer (D-020). */
export const THAWED_WARNING_DAYS = 7

export const NAME_MAX_LENGTH = 200
export const UNIT_MAX_LENGTH = 50

const NUMBER_PATTERN = /^(\d+(\.\d*)?|\.\d+)$/

// numeric(10, 3): up to 7 digits before the point and 3 after (D-010).
const MAX_DECIMALS = 3
const MAX_WHOLE_DIGITS = 7

const decimals = (value: string): number => value.split('.')[1]?.length ?? 0
const wholeDigits = (value: string): number => value.split('.')[0]!.replace(/^0+/, '').length

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer.`)
    .transform((value) => (value === '' ? null : value))

// Any year a person would type on purpose; also keeps years like 0000 away from Postgres.
const MIN_DATE = '1900-01-01'
const MAX_DATE = '2999-12-31'

const calendarDate = (message: string) =>
  z
    .string()
    .trim()
    .refine(
      (value) => parseIsoDate(value) !== null && value >= MIN_DATE && value <= MAX_DATE,
      message,
    )

/** Fields of the add and edit forms, validated the same way the database constrains them. */
export const inventoryItemSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter a name.')
    .max(NAME_MAX_LENGTH, `Name must be ${NAME_MAX_LENGTH} characters or fewer.`),
  quantity: z
    .string()
    .trim()
    .min(1, {error: 'Enter a quantity.', abort: true})
    .refine((value) => !value.startsWith('-'), {
      error: "Quantity can't be negative.",
      abort: true,
    })
    .refine((value) => NUMBER_PATTERN.test(value), {
      error: 'Enter a number like 2 or 1.5.',
      abort: true,
    })
    .refine(
      (value) => decimals(value) <= MAX_DECIMALS,
      `Use at most ${MAX_DECIMALS} decimal places.`,
    )
    .refine(
      (value) => wholeDigits(value) <= MAX_WHOLE_DIGITS,
      'Quantity must be less than 10,000,000.',
    ),
  unit: optionalText(UNIT_MAX_LENGTH, 'Unit'),
  location: z.enum(STORAGE_LOCATIONS, 'Choose a storage location.'),
  dateAdded: calendarDate('Enter the date the item was added.'),
  expirationDate: z.union([
    z
      .string()
      .trim()
      .length(0)
      .transform(() => null),
    calendarDate('Enter a valid expiration date or leave it blank.'),
  ]),
})

export type InventoryItemInput = z.infer<typeof inventoryItemSchema>
export type InventoryField = keyof InventoryItemInput
export type InventoryFormValues = Record<InventoryField, string>

const FIELDS: readonly InventoryField[] = [
  'name',
  'quantity',
  'unit',
  'location',
  'dateAdded',
  'expirationDate',
]

/** What the add and edit forms render: the submitted values plus any field errors. */
export type InventoryFormState = {
  values: InventoryFormValues
  errors?: Partial<Record<InventoryField, string[]>>
  message?: string
  /** Bumped on every submit so the form remounts with the returned values. */
  attempt: number
}

/** Read the form's raw string values, so they can be validated and shown again on error. */
export const readInventoryForm = (formData: FormData): InventoryFormValues => {
  const values = {} as InventoryFormValues
  for (const field of FIELDS) {
    const value = formData.get(field)
    values[field] = typeof value === 'string' ? value : ''
  }
  return values
}

export type InventoryFormResult =
  | {success: true; data: InventoryItemInput}
  | {success: false; errors: Partial<Record<InventoryField, string[]>>}

export const parseInventoryForm = (values: InventoryFormValues): InventoryFormResult => {
  const result = inventoryItemSchema.safeParse(values)
  if (result.success) return {success: true, data: result.data}
  return {success: false, errors: z.flattenError(result.error).fieldErrors}
}

/** Blank form values for a new item, added today. */
export const emptyInventoryForm = (today: IsoDate): InventoryFormValues => ({
  name: '',
  quantity: '',
  unit: '',
  location: 'fridge',
  dateAdded: today,
  expirationDate: '',
})

/** Drizzle returns numerics as strings like "1.500"; show them as "1.5". */
export const formatQuantity = (quantity: string): string => {
  if (!quantity.includes('.')) return quantity
  const trimmed = quantity.replace(/0+$/, '').replace(/\.$/, '')
  return trimmed === '' ? '0' : trimmed
}

export type ExpirationStatus = 'expired' | 'expiring' | 'fresh' | 'none'

/** Expired before today, expiring within `EXPIRING_SOON_DAYS`, fresh, or no date at all. */
export const expirationStatus = (
  expirationDate: IsoDate | null,
  today: IsoDate,
): ExpirationStatus => {
  if (expirationDate === null) return 'none'
  if (expirationDate < today) return 'expired'
  if (expirationDate <= addDays(today, EXPIRING_SOON_DAYS)) return 'expiring'
  return 'fresh'
}

const shortDate = (day: IsoDate, today: IsoDate): string => {
  const sameYear = day.slice(0, 4) === today.slice(0, 4)
  return formatDate(day, {month: 'short', day: 'numeric', year: sameYear ? undefined : 'numeric'})
}

/** A short human label for an item's expiration, relative to today. */
export const expirationLabel = (expirationDate: IsoDate | null, today: IsoDate): string => {
  if (expirationDate === null) return 'No expiration date'
  const days = daysBetween(today, expirationDate)
  if (days < -1) return `Expired ${shortDate(expirationDate, today)}`
  if (days === -1) return 'Expired yesterday'
  if (days === 0) return 'Expires today'
  if (days === 1) return 'Expires tomorrow'
  if (days <= EXPIRING_SOON_DAYS) return `Expires in ${days} days`
  return `Expires ${shortDate(expirationDate, today)}`
}

/** The fields that decide whether an item needs attention. */
export type AlertFields = {
  location: StorageLocation
  dateAdded: IsoDate
  expirationDate: IsoDate | null
  locationChangedOn: IsoDate | null
  previousLocation: StorageLocation | null
}

/**
 * The day the item arrived where it is now: the day it last moved there, or the date added if it
 * never moved. A date added later than the move wins, so editing the date added still resets it.
 */
export const inLocationSince = ({dateAdded, locationChangedOn}: AlertFields): IsoDate => {
  return locationChangedOn !== null && locationChangedOn > dateAdded ? locationChangedOn : dateAdded
}

/** Whole days the item has been in its current location. */
export const daysInLocation = (item: AlertFields, today: IsoDate): number => {
  return daysBetween(inLocationSince(item), today)
}

/**
 * In the fridge because it moved there from the freezer. A date added on or after the move means
 * the item was recorded again, so it counts as a fresh fridge item.
 */
export const isThawed = (item: AlertFields): boolean => {
  return (
    item.location === 'fridge' &&
    item.previousLocation === 'freezer' &&
    item.locationChangedOn !== null &&
    item.locationChangedOn > item.dateAdded
  )
}

/** Days in the fridge before an undated item gets a warning: a week if thawed, else two. */
export const fridgeWarningDays = (item: AlertFields): number => {
  return isThawed(item) ? THAWED_WARNING_DAYS : FRIDGE_WARNING_DAYS
}

/** A fridge item with no expiration date that has been there `fridgeWarningDays` or more. */
export const isLongInFridge = (item: AlertFields, today: IsoDate): boolean => {
  return (
    item.location === 'fridge' &&
    item.expirationDate === null &&
    daysInLocation(item, today) >= fridgeWarningDays(item)
  )
}

export const fridgeAgeLabel = (item: AlertFields, today: IsoDate): string => {
  const days = daysInLocation(item, today)
  return isThawed(item)
    ? `Out of the freezer ${days} days, no expiration date`
    : `In the fridge ${days} days, no expiration date`
}

export type InventoryAlert = 'expired' | 'expiring' | 'longInFridge'

/** Why an item needs attention, if it does: the inventory list and dashboard share this. */
export const inventoryAlert = (item: AlertFields, today: IsoDate): InventoryAlert | null => {
  const status = expirationStatus(item.expirationDate, today)
  if (status === 'expired' || status === 'expiring') return status
  return isLongInFridge(item, today) ? 'longInFridge' : null
}

/** The label to show next to an item: its fridge age when that's the warning, else expiration. */
export const statusLabel = (item: AlertFields, today: IsoDate): string => {
  return isLongInFridge(item, today)
    ? fridgeAgeLabel(item, today)
    : expirationLabel(item.expirationDate, today)
}

const ALERT_ORDER: Record<InventoryAlert, number> = {expired: 0, expiring: 1, longInFridge: 2}

/**
 * Items that need attention, most urgent first: expired, then expiring soon (each by expiration
 * date), then long in the fridge (longest first). Ties go by name, ignoring case.
 */
export const itemsNeedingAttention = <T extends AlertFields & {name: string}>(
  items: T[],
  today: IsoDate,
): T[] => {
  const flagged = items.flatMap((item) => {
    const alert = inventoryAlert(item, today)
    return alert ? [{item, alert}] : []
  })
  const sortKey = ({item, alert}: {item: T; alert: InventoryAlert}): string => {
    return alert === 'longInFridge' ? inLocationSince(item) : item.expirationDate!
  }
  return flagged
    .sort(
      (a, b) =>
        ALERT_ORDER[a.alert] - ALERT_ORDER[b.alert] ||
        sortKey(a).localeCompare(sortKey(b)) ||
        a.item.name.toLowerCase().localeCompare(b.item.name.toLowerCase()),
    )
    .map(({item}) => item)
}

export const formatDateAdded = (dateAdded: IsoDate, today: IsoDate): string => {
  return `Added ${shortDate(dateAdded, today)}`
}

export const INVENTORY_SORTS = ['expiration', 'name'] as const
export type InventorySort = (typeof INVENTORY_SORTS)[number]

/** Which items the list shows: one location or all, sorted by expiration date or by name. */
export type InventoryView = {location: StorageLocation | null; sort: InventorySort}

const firstValue = (value: string | string[] | undefined): string | undefined => {
  return Array.isArray(value) ? value[0] : value
}

/** Read the list's `?location=` and `?sort=` search params, ignoring unknown values. */
export const parseInventoryView = (
  searchParams: Record<string, string | string[] | undefined>,
): InventoryView => {
  const location = z.enum(STORAGE_LOCATIONS).safeParse(firstValue(searchParams.location))
  const sort = z.enum(INVENTORY_SORTS).safeParse(firstValue(searchParams.sort))
  return {
    location: location.success ? location.data : null,
    sort: sort.success ? sort.data : 'expiration',
  }
}

/** The list URL for a view, leaving defaults out of the query string. */
export const inventoryHref = ({location, sort}: InventoryView): string => {
  const params = new URLSearchParams()
  if (location) params.set('location', location)
  if (sort !== 'expiration') params.set('sort', sort)
  const query = params.toString()
  return query ? `/inventory?${query}` : '/inventory'
}

/** Split items into storage-location groups, in the PRD's location order, keeping item order. */
export const groupByLocation = <T extends {location: StorageLocation}>(
  items: T[],
  locations: readonly StorageLocation[] = STORAGE_LOCATIONS,
): {location: StorageLocation; items: T[]}[] => {
  return locations.map((location) => ({
    location,
    items: items.filter((item) => item.location === location),
  }))
}

/** Form values for editing a saved item. */
export const toInventoryFormValues = (item: {
  name: string
  quantity: string
  unit: string | null
  location: StorageLocation
  dateAdded: IsoDate
  expirationDate: IsoDate | null
}): InventoryFormValues => ({
  name: item.name,
  quantity: formatQuantity(item.quantity),
  unit: item.unit ?? '',
  location: item.location,
  dateAdded: item.dateAdded,
  expirationDate: item.expirationDate ?? '',
})
