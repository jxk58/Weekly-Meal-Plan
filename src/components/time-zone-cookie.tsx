"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { isValidTimeZone, TIME_ZONE_COOKIE, TIME_ZONE_COOKIE_MAX_AGE } from "@/lib/time-zone";

function readCookie(name: string): string | undefined {
  const prefix = `${name}=`;
  return document.cookie
    .split("; ")
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
}

/**
 * Tells the server the browser's time zone (D-006). On every full page load it rewrites the
 * cookie, and if the zone changed (first visit, travel, or a bad cookie) it re-renders the
 * page so "today" is computed in the right zone. Renders nothing.
 */
export function TimeZoneCookie() {
  const router = useRouter();

  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!isValidTimeZone(zone)) return;

    const previous = readCookie(TIME_ZONE_COOKIE);
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${TIME_ZONE_COOKIE}=${zone}; Path=/; Max-Age=${TIME_ZONE_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;

    if (previous !== zone) router.refresh();
  }, [router]);

  return null;
}
