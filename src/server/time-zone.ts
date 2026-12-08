import "server-only";

import { cookies } from "next/headers";
import { connection } from "next/server";

import { type IsoDate, todayIn } from "@/lib/dates";
import { resolveTimeZone, TIME_ZONE_COOKIE } from "@/lib/time-zone";
import { getEnv } from "@/server/env";

/**
 * The time zone for this request (D-006): the browser's zone from the `tz` cookie, or
 * `APP_TIME_ZONE` when the cookie is missing or invalid. Reads cookies, so call it inside
 * `<Suspense>`.
 */
export async function getTimeZone(): Promise<string> {
  const cookieStore = await cookies();
  return resolveTimeZone(cookieStore.get(TIME_ZONE_COOKIE)?.value, getEnv().APP_TIME_ZONE);
}

/** Today's calendar date in this request's time zone. Call it inside `<Suspense>`. */
export async function getToday(): Promise<IsoDate> {
  const timeZone = await getTimeZone();
  await connection(); // "today" must be computed per request, never at build time.
  return todayIn(timeZone);
}
