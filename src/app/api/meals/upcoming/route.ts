import {connection} from 'next/server'

import {addDays, todayIn, weekStart} from '@/lib/dates'
import {UPCOMING_MEAL_DAYS, upcomingMeals} from '@/lib/meals'
import {resolveTimezone} from '@/lib/time'
import {getEnv} from '@/server/env'
import {listMealsBetween} from '@/server/services/meals'

/**
 * The meals that are not over yet, from now through the next week, for the iPhone home screen
 * widget (D-021). `?tz=` is the caller's IANA time zone, since a widget sends no cookies; it
 * falls back to `APP_TIME_ZONE`.
 */
export const GET = async (request: Request) => {
  await connection() // per request: "now" and the meals must be fresh
  const url = new URL(request.url)
  const timeZone = resolveTimezone(url.searchParams.get('tz') ?? undefined, getEnv().APP_TIME_ZONE)
  const now = Date.now()
  const today = todayIn(timeZone, new Date(now))
  const meals = await listMealsBetween(today, addDays(today, UPCOMING_MEAL_DAYS - 1))

  return Response.json(
    {
      timeZone,
      today,
      meals: upcomingMeals(meals, now, timeZone).map((meal) => ({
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
