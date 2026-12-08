// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

// DB-backed: runs against a real Postgres when TEST_DATABASE_URL is set (CI sets it).
const testDatabaseUrl = process.env.TEST_DATABASE_URL;

/** Load the service fresh so getEnv() and getDb() pick up this test's DATABASE_URL. */
async function loadCheckDatabase(databaseUrl: string | undefined) {
  vi.resetModules();
  if (databaseUrl === undefined) vi.stubEnv("DATABASE_URL", undefined);
  else vi.stubEnv("DATABASE_URL", databaseUrl);
  const { checkDatabase } = await import("./health");
  return checkDatabase;
}

describe("checkDatabase", () => {
  beforeEach(() => vi.unstubAllEnvs());
  afterEach(() => vi.unstubAllEnvs());

  it("reports not_configured when DATABASE_URL is unset", async () => {
    const checkDatabase = await loadCheckDatabase(undefined);
    await expect(checkDatabase()).resolves.toEqual({ status: "not_configured" });
  });

  it("reports only an error code when the server can't be reached", async () => {
    const checkDatabase = await loadCheckDatabase("postgresql://someone:secret@127.0.0.1:1/db");
    const result = await checkDatabase();
    expect(result).toEqual({ status: "error", code: "ECONNREFUSED" });
    expect(JSON.stringify(result)).not.toContain("secret");
  });

  it.skipIf(!testDatabaseUrl)("reports ok against a real Postgres", async () => {
    const checkDatabase = await loadCheckDatabase(testDatabaseUrl);
    const result = await checkDatabase();
    expect(result).toMatchObject({ status: "ok" });
  });

  it.skipIf(!testDatabaseUrl)("reports the auth error code for a wrong password", async () => {
    const url = new URL(testDatabaseUrl!);
    url.password = "definitely-wrong";
    const checkDatabase = await loadCheckDatabase(url.toString());
    await expect(checkDatabase()).resolves.toEqual({ status: "error", code: "28P01" });
  });
});
