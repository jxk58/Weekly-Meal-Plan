import "server-only";

import { sql } from "drizzle-orm";

import { getDb } from "@/server/db/client";
import { getEnv } from "@/server/env";

export type DatabaseHealth =
  | { status: "ok"; latencyMs: number }
  | { status: "not_configured" }
  | { status: "error"; code: string };

const DEFAULT_TIMEOUT_MS = 5_000;

/**
 * Run a trivial query to prove the app can reach Postgres. Only an error code is returned,
 * never the driver's message, because that can include the host or user from the connection string.
 */
export async function checkDatabase(timeoutMs = DEFAULT_TIMEOUT_MS): Promise<DatabaseHealth> {
  if (!getEnv().DATABASE_URL) return { status: "not_configured" };

  const started = performance.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(Object.assign(new Error("timeout"), { code: "TIMEOUT" })),
      timeoutMs,
    );
  });

  try {
    await Promise.race([getDb().execute(sql`select 1`), timeout]);
    return { status: "ok", latencyMs: Math.round(performance.now() - started) };
  } catch (error) {
    return { status: "error", code: errorCode(error) };
  } finally {
    clearTimeout(timer);
  }
}

function errorCode(error: unknown): string {
  // Drizzle wraps driver errors; the postgres.js error (with its code) is the cause.
  for (let e: unknown = error; e instanceof Error; e = e.cause) {
    if ("code" in e && typeof e.code === "string") return e.code;
  }
  return "UNKNOWN";
}
