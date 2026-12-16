import type {Metadata} from 'next'
import Link from 'next/link'
import {redirect} from 'next/navigation'
import {Suspense} from 'react'

import {Empty} from '@/components/card'
import {addDays, formatDate, type IsoDate, parseIsoDate, weekDates} from '@/lib/dates'
import {labelFor, MEAL_TYPES, type MealType} from '@/lib/domain'
import {groupBySlot, mealTypeSchema, slotKey, weekColumns} from '@/lib/meals'
import type {MealPlanEntry} from '@/server/db/schema'
import {listMealsForWeek} from '@/server/services/meals'
import {getToday} from '@/server/time'

import {MealForm} from '@/app/meals/meal-form'
import {WeekScroller} from '@/app/meals/week-scroller'

export const metadata: Metadata = {title: 'Meals'}

const MealsPage: React.FC<PageProps<'/meals'>> = ({searchParams}) => {
  return (
    // D-022: the week needs more room than the other pages, so it breaks out of the layout's
    // max-w-5xl column (up to 80rem, keeping a 1rem margin on each side).
    <div className="relative left-1/2 w-[min(80rem,calc(100vw-2rem))] -translate-x-1/2 space-y-4">
      <h1 className="text-3xl font-bold">Meal plan</h1>
      <Suspense fallback={<Empty>Loading week…</Empty>}>
        <WeekView searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

type WeekViewProps = {
  searchParams: PageProps<'/meals'>['searchParams']
}

/**
 * The open form lives in the URL (D-014): `?add=<meal type>&day=<date>` opens the add form in
 * that slot and `?edit=<id>` opens a meal's edit form; `&confirmDelete=1` adds the delete
 * confirmation to it (D-022). Plain links, so it works without JS.
 */
const WeekView: React.FC<WeekViewProps> = async ({searchParams}) => {
  const {week, add, day, edit, confirmDelete} = await searchParams
  const today = await getToday()

  let anchor: string
  if (week === undefined) {
    anchor = today
  } else {
    const parsed = typeof week === 'string' ? parseIsoDate(week) : null
    if (!parsed) redirect('/meals')
    anchor = parsed
  }

  const days = weekDates(anchor)
  const weekHref = `/meals?week=${days[0]}`
  const prevWeek = addDays(days[0], -7)
  const nextWeek = addDays(days[0], 7)

  const weekMeals = await listMealsForWeek(days[0])
  const slots = groupBySlot(weekMeals)
  // One form at a time: an edit link wins over an add link if a URL somehow has both.
  const editId = typeof edit === 'string' ? edit : null
  const addType = mealTypeSchema.safeParse(add)
  const addSlot =
    !editId && addType.success && typeof day === 'string' && days.includes(day)
      ? slotKey(day, addType.data)
      : null

  const editMeal = editId ? weekMeals.find((meal) => meal.id === editId) : undefined
  // The day that holds the open form widens; the tag says what the form is doing (D-022).
  const expanded: {date: IsoDate; tag: string} | null = editMeal
    ? {date: editMeal.date, tag: `Editing ${editMeal.mealType}`}
    : addSlot && addType.success && typeof day === 'string'
      ? {date: day, tag: `Adding ${addType.data}`}
      : null
  const confirmingDelete = editMeal !== undefined && confirmDelete === '1'

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold">
          Week of {formatDate(days[0], {month: 'short', day: 'numeric', year: 'numeric'})}
        </h2>
        <nav aria-label="Week" className="flex gap-3">
          <Link href={`/meals?week=${prevWeek}`}>← Prev</Link>
          <Link href="/meals">Today</Link>
          <Link href={`/meals?week=${nextWeek}`}>Next →</Link>
        </nav>
      </div>

      <WeekScroller
        day={expanded?.date ?? (days.includes(today) ? today : null)}
        open={expanded !== null}
      >
        <ol
          aria-label="Days of the week"
          className="grid gap-2 transition-[grid-template-columns] duration-300 ease-out motion-reduce:transition-none sm:gap-3"
          style={{gridTemplateColumns: weekColumns(days, expanded?.date ?? null)}}
        >
          {days.map((date) => {
            const isToday = date === today
            const isExpanded = expanded?.date === date
            const dimmed = expanded !== null && !isExpanded
            return (
              <li
                key={date}
                data-day={date}
                className={[
                  'row-span-4 grid grid-rows-subgrid gap-0 rounded-xl border bg-surface px-3 py-3 transition-opacity motion-reduce:transition-none',
                  isExpanded || isToday ? 'border-accent' : 'border-border',
                  isExpanded ? 'border-2 px-4' : '',
                  dimmed ? 'opacity-70 hover:opacity-100 focus-within:opacity-100' : '',
                ].join(' ')}
              >
                <div className="flex flex-wrap items-center justify-between gap-1 border-b border-border pb-2">
                  <h3 className="text-lg font-semibold whitespace-nowrap">
                    {formatDate(date, {weekday: 'short'})}{' '}
                    <span className="font-normal text-muted">
                      {formatDate(date, {month: '2-digit', day: '2-digit'})}
                    </span>
                  </h3>
                  <div className="flex flex-wrap gap-1">
                    {isToday ? <Tag>Today</Tag> : null}
                    {isExpanded ? <Tag>{expanded.tag}</Tag> : null}
                  </div>
                </div>
                {MEAL_TYPES.map((mealType) => {
                  const key = slotKey(date, mealType)
                  return (
                    <MealSlot
                      key={key}
                      date={date}
                      mealType={mealType}
                      meals={slots.get(key) ?? []}
                      adding={addSlot === key}
                      editId={editId}
                      confirmingDelete={confirmingDelete}
                      weekHref={weekHref}
                    />
                  )
                })}
              </li>
            )
          })}
        </ol>
      </WeekScroller>
    </>
  )
}

type TagProps = {
  children: React.ReactNode
}

const Tag: React.FC<TagProps> = ({children}) => {
  return (
    <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-background">
      {children}
    </span>
  )
}

type MealSlotProps = {
  date: IsoDate
  mealType: MealType
  meals: MealPlanEntry[]
  adding: boolean
  editId: string | null
  confirmingDelete: boolean
  weekHref: string
}

const MealSlot: React.FC<MealSlotProps> = ({
  date,
  mealType,
  meals,
  adding,
  editId,
  confirmingDelete,
  weekHref,
}) => {
  const slotLabel = `${labelFor(mealType)} on ${formatDate(date, {weekday: 'long', month: 'short', day: 'numeric'})}`
  const headingId = `slot-${date}-${mealType}`
  const active = adding || meals.some((meal) => meal.id === editId)

  return (
    <section
      aria-labelledby={headingId}
      className="flex min-w-0 flex-col border-b border-border py-3 last:border-b-0 last:pb-0"
    >
      <h4
        id={headingId}
        className={`text-xs font-semibold tracking-wide uppercase ${active ? 'text-accent' : 'text-muted'}`}
        aria-label={slotLabel}
      >
        {labelFor(mealType)}
      </h4>

      {meals.length === 0 && !adding ? <Empty>No meal</Empty> : null}

      {meals.length > 0 ? (
        <ul className="mt-1 space-y-2">
          {meals.map((meal) =>
            meal.id === editId ? (
              <li key={meal.id}>
                <MealForm
                  id={meal.id}
                  date={meal.date}
                  mealType={meal.mealType}
                  mealName={meal.mealName}
                  notes={meal.notes}
                  cancelHref={weekHref}
                  editHref={`${weekHref}&edit=${meal.id}`}
                  deleteHref={`${weekHref}&edit=${meal.id}&confirmDelete=1`}
                  confirmingDelete={confirmingDelete}
                />
              </li>
            ) : (
              <li key={meal.id} className="flex flex-wrap items-start justify-between gap-x-2">
                <div className="min-w-0 flex-1 basis-24">
                  <p className="break-words">{meal.mealName}</p>
                  {meal.notes ? (
                    <p className="text-sm break-words whitespace-pre-line text-muted">
                      {meal.notes}
                    </p>
                  ) : null}
                </div>
                <Link
                  href={`${weekHref}&edit=${meal.id}`}
                  className="shrink-0 text-sm"
                  aria-label={`Edit ${meal.mealName}`}
                >
                  Edit
                </Link>
              </li>
            ),
          )}
        </ul>
      ) : null}

      {adding ? (
        <MealForm date={date} mealType={mealType} cancelHref={weekHref} />
      ) : (
        <Link
          href={`${weekHref}&add=${mealType}&day=${date}`}
          className="mt-auto pt-2 text-sm"
          aria-label={`Add ${slotLabel}`}
        >
          + Add
        </Link>
      )}
    </section>
  )
}

export default MealsPage
