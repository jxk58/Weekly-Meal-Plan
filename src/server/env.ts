import "server-only";

import { z } from "zod";

import { isValidTimezone } from "@/lib/time";

/** The only place environment variables are read. Validated once, on first use. */
const envSchema = z.object({
  // Supabase pooled (transaction mode, port 6543) URL at runtime. Optional until models land.
  DATABASE_URL: z.url().optional(),
  // Fallback IANA zone for "today" when the browser's `tz` cookie is missing or invalid (D-006).
  APP_TIME_ZONE: z
    .string()
    .default("UTC")
    .refine(isValidTimezone, "APP_TIME_ZONE must be a valid IANA time zone"),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

export function getEnv(): Env {
  cached ??= envSchema.parse(process.env);
  return cached;
}
