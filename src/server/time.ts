import "server-only";

import { cookies } from "next/headers";
import { connection } from "next/server";

import { type IsoDate, todayIn } from "@/lib/dates";
import { resolveTimezone, TIMEZONE_COOKIE } from "@/lib/time";
import { getEnv } from "@/server/env";

/**
 * The time zone for this request (D-006): the browser's zone from the `tz` cookie, or
 * `APP_TIME_ZONE` when the cookie is missing or invalid. Reads cookies, so call it inside
 * `<Suspense>`.
 */
export async function getTimezone(): Promise<string> {
  const cookieStore = await cookies();
  return resolveTimezone(cookieStore.get(TIMEZONE_COOKIE)?.value, getEnv().APP_TIME_ZONE);
}

/** Today's calendar date in this request's time zone. Call it inside `<Suspense>`. */
export async function getToday(): Promise<IsoDate> {
  const timeZone = await getTimezone();
  await connection(); // "today" must be computed per request, never at build time.
  return todayIn(timeZone);
}
