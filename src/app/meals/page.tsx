import type {Metadata} from 'next'
import Link from 'next/link'
import {redirect} from 'next/navigation'
import {Suspense} from 'react'

import {Card, Empty} from '@/components/card'
import {addDays, formatDate, type IsoDate, parseIsoDate, weekDates} from '@/lib/dates'
import {labelFor, MEAL_TYPES, type MealType} from '@/lib/domain'
import {groupBySlot, mealTypeSchema, slotKey} from '@/lib/meals'
import type {MealPlanEntry} from '@/server/db/schema'
import {listMealsForWeek} from '@/server/services/meals'
import {getToday} from '@/server/time'

import {deleteMealAction} from '@/app/meals/actions'
import {MealForm} from '@/app/meals/meal-form'

export const metadata: Metadata = {title: 'Meals'}

const MealsPage: React.FC<PageProps<'/meals'>> = ({searchParams}) => {
  return (
    <div className="space-y-4">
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
 * that slot and `?edit=<id>` opens a meal's edit form. Plain links, so it works without JS.
 */
const WeekView: React.FC<WeekViewProps> = async ({searchParams}) => {
  const {week, add, day, edit} = await searchParams

  let anchor: string
  if (week === undefined) {
    anchor = await getToday()
  } else {
    const parsed = typeof week === 'string' ? parseIsoDate(week) : null
    if (!parsed) redirect('/meals')
    anchor = parsed
  }

  const days = weekDates(anchor)
  const weekHref = `/meals?week=${days[0]}`
  const prevWeek = addDays(days[0], -7)
  const nextWeek = addDays(days[0], 7)

  const slots = groupBySlot(await listMealsForWeek(days[0]))
  // One form at a time: an edit link wins over an add link if a URL somehow has both.
  const editId = typeof edit === 'string' ? edit : null
  const addType = mealTypeSchema.safeParse(add)
  const addSlot =
    !editId && addType.success && typeof day === 'string' && days.includes(day)
      ? slotKey(day, addType.data)
      : null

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

      <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(220px,1fr))]">
        {days.map((date) => (
          <Card
            key={date}
            title={
              <>
                {formatDate(date, {weekday: 'short'})}{' '}
                <span className="font-normal text-muted">
                  {formatDate(date, {month: '2-digit', day: '2-digit'})}
                </span>
              </>
            }
          >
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
                  weekHref={weekHref}
                />
              )
            })}
          </Card>
        ))}
      </div>
    </>
  )
}

type MealSlotProps = {
  date: IsoDate
  mealType: MealType
  meals: MealPlanEntry[]
  adding: boolean
  editId: string | null
  weekHref: string
}

const MealSlot: React.FC<MealSlotProps> = ({date, mealType, meals, adding, editId, weekHref}) => {
  const slotLabel = `${labelFor(mealType)} on ${formatDate(date, {weekday: 'long', month: 'short', day: 'numeric'})}`
  const headingId = `slot-${date}-${mealType}`

  return (
    <section aria-labelledby={headingId} className="mt-2">
      <h3
        id={headingId}
        className="text-xs font-semibold tracking-wide text-muted uppercase"
        aria-label={slotLabel}
      >
        {labelFor(mealType)}
      </h3>

      {meals.length === 0 && !adding ? <Empty>No meal</Empty> : null}

      {meals.length > 0 ? (
        <ul className="space-y-1">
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
                />
                <form action={deleteMealAction} className="mt-1">
                  <input type="hidden" name="id" value={meal.id} />
                  <input type="hidden" name="week" value={date} />
                  <button
                    type="submit"
                    className="text-sm text-red-700 underline dark:text-red-400"
                    aria-label={`Delete ${meal.mealName}`}
                  >
                    Delete meal
                  </button>
                </form>
              </li>
            ) : (
              <li key={meal.id} className="flex items-start justify-between gap-2">
                <div className="min-w-0">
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
          className="text-sm"
          aria-label={`Add ${slotLabel}`}
        >
          + Add
        </Link>
      )}
    </section>
  )
}

export default MealsPage
