import { describe, expect, it } from "vitest";

import { isValidTimezone, resolveTimezone } from "./time";

describe("isValidTimezone", () => {
  it("accepts IANA zone names", () => {
    expect(isValidTimezone("UTC")).toBe(true);
    expect(isValidTimezone("America/Los_Angeles")).toBe(true);
    expect(isValidTimezone("America/Argentina/Buenos_Aires")).toBe(true);
    expect(isValidTimezone("Etc/GMT+5")).toBe(true);
    expect(isValidTimezone("+05:30")).toBe(true);
  });

  it("rejects unknown zones, empty values and unexpected characters", () => {
    expect(isValidTimezone("")).toBe(false);
    expect(isValidTimezone("Mars/Olympus_Mons")).toBe(false);
    expect(isValidTimezone("America/Los Angeles")).toBe(false);
    expect(isValidTimezone("UTC;path=/")).toBe(false);
    expect(isValidTimezone(`America/${"x".repeat(100)}`)).toBe(false);
  });
});

describe("resolveTimezone", () => {
  it("uses the cookie's zone when it is valid", () => {
    expect(resolveTimezone("Asia/Tokyo", "UTC")).toBe("Asia/Tokyo");
  });

  it("falls back when the cookie is missing or invalid", () => {
    expect(resolveTimezone(undefined, "America/New_York")).toBe("America/New_York");
    expect(resolveTimezone("not-a-zone", "America/New_York")).toBe("America/New_York");
  });
});
