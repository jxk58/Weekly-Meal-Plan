import {connection} from 'next/server'
import {z} from 'zod'

import {addDays, todayIn, weekStart} from '@/lib/dates'
import {mealListQuerySchema, upcomingMeals, withSlotEnds} from '@/lib/meals'
import {resolveTimezone} from '@/lib/time'
import {getEnv} from '@/server/env'
import {listMealsBetween} from '@/server/services/meals'

/**
 * The planned meals, filtered by the query (D-021): `from` (default today in `tz`), `days`,
 * `upcoming=true` to leave out meals whose slot is over, and `tz`, the caller's IANA time zone
 * (a home screen widget sends no cookies). An unknown `tz` falls back to `APP_TIME_ZONE`.
 */
export const GET = async (request: Request) => {
  await connection() // per request: "now" and the meals must be fresh
  const url = new URL(request.url)
  const query = mealListQuerySchema.safeParse(Object.fromEntries(url.searchParams))
  if (!query.success) {
    return Response.json(
      {error: 'Invalid query', fields: z.flattenError(query.error).fieldErrors},
      {status: 400, headers: {'Cache-Control': 'no-store'}},
    )
  }

  const {days, upcoming, tz} = query.data
  const timeZone = resolveTimezone(tz, getEnv().APP_TIME_ZONE)
  const now = Date.now()
  const from = query.data.from ?? todayIn(timeZone, new Date(now))
  const to = addDays(from, days - 1)
  const listed = await listMealsBetween(from, to)
  const meals = upcoming ? upcomingMeals(listed, now, timeZone) : withSlotEnds(listed, timeZone)

  return Response.json(
    {
      timeZone,
      from,
      to,
      meals: meals.map((meal) => ({
        id: meal.id,
        date: meal.date,
        mealType: meal.mealType,
        mealName: meal.mealName,
        notes: meal.notes,
        endsAt: meal.endsAt,
        url: new URL(`/meals?week=${weekStart(meal.date)}`, url.origin).toString(),
      })),
    },
    {headers: {'Cache-Control': 'no-store'}},
  )
}
