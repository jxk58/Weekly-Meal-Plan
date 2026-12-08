// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const cookieValue = vi.hoisted(() => ({ current: undefined as string | undefined }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "tz" && cookieValue.current !== undefined
        ? { name, value: cookieValue.current }
        : undefined,
  }),
}));

vi.mock("next/server", () => ({ connection: async () => {} }));

/** Load fresh so getEnv() picks up this test's APP_TIME_ZONE. */
async function load(appTimeZone: string) {
  vi.resetModules();
  vi.stubEnv("APP_TIME_ZONE", appTimeZone);
  return import("./time-zone");
}

describe("getTimeZone and getToday", () => {
  beforeEach(() => {
    cookieValue.current = undefined;
    vi.useFakeTimers();
    // 06:30 UTC on Tuesday: still Monday in Los Angeles.
    vi.setSystemTime(new Date("2026-12-08T06:30:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("uses the browser's zone from the cookie", async () => {
    cookieValue.current = "America/Los_Angeles";
    const { getTimeZone, getToday } = await load("UTC");
    await expect(getTimeZone()).resolves.toBe("America/Los_Angeles");
    await expect(getToday()).resolves.toBe("2026-12-07");
  });

  it("falls back to APP_TIME_ZONE on the first visit, before the cookie exists", async () => {
    const { getTimeZone, getToday } = await load("Asia/Tokyo");
    await expect(getTimeZone()).resolves.toBe("Asia/Tokyo");
    await expect(getToday()).resolves.toBe("2026-12-08");
  });

  it("falls back to APP_TIME_ZONE when the cookie is invalid", async () => {
    cookieValue.current = "Nowhere/Special";
    const { getTimeZone } = await load("Europe/Berlin");
    await expect(getTimeZone()).resolves.toBe("Europe/Berlin");
  });
});
