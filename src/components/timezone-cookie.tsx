"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { isValidTimezone, TIMEZONE_COOKIE, TIMEZONE_COOKIE_MAX_AGE } from "@/lib/time";

function readCookie(name: string): string | undefined {
  const prefix = `${name}=`;
  return document.cookie
    .split("; ")
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
}

/**
 * Tells the server the browser's time zone (D-006). On every full page load it rewrites the
 * cookie, and if the zone changed (first visit, travel, or a bad cookie) and the cookie was
 * saved, it re-renders the page so "today" is computed in the right zone. Renders nothing.
 */
export function TimezoneCookie() {
  const router = useRouter();

  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!isValidTimezone(zone)) return;

    const previous = readCookie(TIMEZONE_COOKIE);
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${TIMEZONE_COOKIE}=${zone}; Path=/; Max-Age=${TIMEZONE_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;

    // Only refresh if the write stuck. If cookies are blocked, refreshing would cost a second
    // server render on every load and still render in the fallback zone.
    if (previous !== zone && readCookie(TIMEZONE_COOKIE) === zone) router.refresh();
  }, [router]);

  return null;
}
