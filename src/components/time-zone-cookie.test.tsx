import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TimeZoneCookie } from "./time-zone-cookie";

const refresh = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

function setBrowserZone(timeZone: string) {
  const original = Intl.DateTimeFormat.prototype.resolvedOptions;
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(function (
    this: Intl.DateTimeFormat,
  ) {
    return { ...original.call(this), timeZone };
  });
}

function clearCookie() {
  document.cookie = "tz=; Path=/; Max-Age=0";
}

beforeEach(() => {
  clearCookie();
  refresh.mockClear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  clearCookie();
});

describe("TimeZoneCookie", () => {
  it("sets the cookie and refreshes on the first visit", () => {
    setBrowserZone("America/Los_Angeles");
    render(<TimeZoneCookie />);
    expect(document.cookie).toContain("tz=America/Los_Angeles");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("does not refresh when the cookie already matches", () => {
    document.cookie = "tz=America/Los_Angeles; Path=/";
    setBrowserZone("America/Los_Angeles");
    render(<TimeZoneCookie />);
    expect(document.cookie).toContain("tz=America/Los_Angeles");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("updates the cookie and refreshes after the zone changes", () => {
    document.cookie = "tz=America/Los_Angeles; Path=/";
    setBrowserZone("Europe/London");
    render(<TimeZoneCookie />);
    expect(document.cookie).toContain("tz=Europe/London");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("leaves the cookie alone if the browser reports an unusable zone", () => {
    setBrowserZone("Not/AZone");
    render(<TimeZoneCookie />);
    expect(document.cookie).not.toContain("tz=");
    expect(refresh).not.toHaveBeenCalled();
  });
});
