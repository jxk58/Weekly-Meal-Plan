/**
 * The browser reports its IANA time zone in a cookie (see `TimeZoneCookie`), and the server
 * uses it to decide what "today" is (D-006). Pure helpers shared by both sides.
 */

export const TIME_ZONE_COOKIE = "tz";

/** One year. The cookie is rewritten on every page load, so this only bounds idle devices. */
export const TIME_ZONE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

// IANA names use letters, digits, "/", "_", "+" and "-" (e.g. "Etc/GMT+5"). All are valid
// cookie characters, so the value is stored as is, without URL encoding.
const ZONE_SHAPE = /^[A-Za-z0-9_+\-/]{1,64}$/;

/** True if `zone` is an IANA time zone name this runtime's `Intl` understands. */
export function isValidTimeZone(zone: string): boolean {
  if (!ZONE_SHAPE.test(zone)) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The cookie's zone if it is valid, otherwise `fallback`. */
export function resolveTimeZone(cookieValue: string | undefined, fallback: string): string {
  return cookieValue !== undefined && isValidTimeZone(cookieValue) ? cookieValue : fallback;
}
