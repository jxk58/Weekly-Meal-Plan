import 'server-only'

import {drizzle} from 'drizzle-orm/postgres-js'
import postgres from 'postgres'

import {getEnv} from '@/server/env'

import * as schema from './schema'

/**
 * postgres.js settings for Supabase's transaction pooler (port 6543). TLS comes from
 * `?sslmode=require` in the URL.
 */
export const CLIENT_OPTIONS = {
  // Serverless: one connection per function instance; Supabase's pooler does the pooling.
  max: 1,
  // postgres.js prepares statements by default, and the transaction pooler doesn't support them.
  prepare: false,
  // postgres.js pipelines concurrent queries on a connection by default. The transaction pooler
  // never answers pipelined queries, so one Promise.all hung the connection and every page that
  // used it afterwards (D-018). One query in flight at a time; the rest wait their turn.
  max_pipeline: 1,
  // Seconds. If the pooler stops answering, fail the query (the page shows its error) and
  // reconnect, rather than hang until the platform kills the function.
  connect_timeout: 10,
  query_timeout: 15,
} satisfies postgres.Options<Record<string, postgres.PostgresType>>

const createDb = () => {
  const url = getEnv().DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set')
  const client = postgres(url, CLIENT_OPTIONS)
  return drizzle(client, {schema, casing: 'snake_case'})
}

let db: ReturnType<typeof createDb> | undefined

/** Lazily create the client so builds and pages that don't touch the DB never need DATABASE_URL. */
export const getDb = () => {
  db ??= createDb()
  return db
}
