import { describe, expect, it } from "vitest";

import { isValidTimeZone, resolveTimeZone } from "./time-zone";

describe("isValidTimeZone", () => {
  it("accepts IANA zone names", () => {
    expect(isValidTimeZone("UTC")).toBe(true);
    expect(isValidTimeZone("America/Los_Angeles")).toBe(true);
    expect(isValidTimeZone("America/Argentina/Buenos_Aires")).toBe(true);
    expect(isValidTimeZone("Etc/GMT+5")).toBe(true);
  });

  it("rejects unknown zones, empty values and unexpected characters", () => {
    expect(isValidTimeZone("")).toBe(false);
    expect(isValidTimeZone("Mars/Olympus_Mons")).toBe(false);
    expect(isValidTimeZone("America/Los Angeles")).toBe(false);
    expect(isValidTimeZone("UTC;path=/")).toBe(false);
    expect(isValidTimeZone(`America/${"x".repeat(100)}`)).toBe(false);
  });
});

describe("resolveTimeZone", () => {
  it("uses the cookie's zone when it is valid", () => {
    expect(resolveTimeZone("Asia/Tokyo", "UTC")).toBe("Asia/Tokyo");
  });

  it("falls back when the cookie is missing or invalid", () => {
    expect(resolveTimeZone(undefined, "America/New_York")).toBe("America/New_York");
    expect(resolveTimeZone("not-a-zone", "America/New_York")).toBe("America/New_York");
  });
});
