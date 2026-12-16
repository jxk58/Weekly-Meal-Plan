# Deployment and migrations

How the app connects to its databases, how schema changes reach them, and how it's deployed. Conventions for writing code are in [CLAUDE.md](CLAUDE.md).

## Environments and databases

There are two Supabase projects (D-017):

- **`weekly-meal-plan`** is production. Only Vercel's Production environment uses it.
- **`weekly-meal-plan-dev`** is for development and previews. Your `.env.local` and Vercel's Preview and Development environments use it.

Never point `.env.local` at production for day-to-day work.

| Where              | `DATABASE_URL` points at |
| ------------------ | ------------------------ |
| `.env.local`       | dev project              |
| Vercel Development | dev project              |
| Vercel Preview     | dev project              |
| Vercel Production  | production project       |

## Connecting to Supabase

These steps use the dev project for `.env.local`. Use the same steps to get the production strings.

1. In the Supabase dashboard, open the project and click **Connect**.
2. Copy the **Transaction pooler** string (port 6543). Its user is `postgres.<project-ref>`. Put in your database password and add `?sslmode=require` to the end. That's `DATABASE_URL`.
3. Copy the **Session pooler** string (same host, port 5432), with the same password and `?sslmode=require`. That's `MIGRATION_DATABASE_URL`. Skip the "Direct connection" (`db.<project-ref>.supabase.co`): it's IPv6-only unless the project has the IPv4 add-on, so it fails from most home networks and from Vercel.
4. Put both in `.env.local`, plus `APP_TIME_ZONE` (for example `America/Los_Angeles`). The app uses your browser's time zone for "today", and this is only the fallback for a first visit.
5. Run `npm run db:migrate` to create the tables and seed the stores. It connects through `MIGRATION_DATABASE_URL`.
6. Run `npm run dev` and open http://localhost:3000/api/health. A working connection returns `"database": { "status": "ok", ... }`. A failure returns HTTP 503 with an error code only, for example `28P01` (wrong password), `ENOTFOUND` (wrong host), `TIMEOUT` or `CONNECT_TIMEOUT` (network or IPv6 problem).

If the password contains characters such as `@`, `:`, `/` or `#`, percent-encode them in the URL, or reset the password to letters and digits.

### Why two connection strings

- **Runtime** uses the transaction pooler (port 6543) with `?sslmode=require`. `getDb()` keeps one connection per function instance and passes `prepare: false`, because postgres.js prepares statements by default and the transaction pooler doesn't support them (D-005).
- **Migrations** use `MIGRATION_DATABASE_URL`, the session pooler (same host, port 5432). `npm run db:migrate` falls back to `DATABASE_URL` when it's unset. The direct `db.<ref>.supabase.co` host is IPv6-only without the IPv4 add-on.

## Migrations

- Every schema change goes through `npm run db:generate` and a committed migration in `drizzle/`. Never use `drizzle-kit push` against Supabase, and never edit the hosted schema by hand.
- Review the generated SQL before committing. drizzle-kit can turn a rename into a drop-and-add. Each migration should be one logical change, committed together with its schema change.
- Never edit a migration that has already been applied to a hosted database. Add a new one instead.
- Vercel doesn't run migrations. When a change adds a migration:
  1. Run `npm run db:migrate` against the dev project (your `.env.local`).
  2. Before deploying that change to production, run it once more with `MIGRATION_DATABASE_URL` set to the production session pooler string (for example in your shell for that one command).
  3. After the deploy, check `/api/health` on the production deployment.

## Deploying to Vercel

- The Vercel project's Framework Preset is set to Next.js in the dashboard; there is no `vercel.json`. Don't override the output directory, because Vercel handles `.next` itself. The Node version comes from `engines` in `package.json`.
- Set `DATABASE_URL` per environment, as in the table above: the production project's transaction pooler string for Production, and the dev project's for Preview and Development. Set `APP_TIME_ZONE` (the fallback zone for a first visit) in each environment too.
- A changed variable only reaches new deployments, so redeploy after changing one.
- The project's Ignored Build Step (Settings, Git) is `test ! -f package.json` (D-024). It skips any commit without a `package.json`, such as the orphan branches that hold PR recordings (`docs/pr-media`), so they don't show as failed deployments. Every app branch has a `package.json` and builds as usual. A `vercel.json` can't do this, because Vercel reads it from the commit it deploys, and media branches don't have the app's files.
- Keep the deployment private (Vercel Deployment Protection, or app-level auth) until access control is decided. The repo is public, so the deployed app must not be.

## Health check

`GET /api/health` runs `select 1` and reports the database status: `ok`, `not_configured`, or `error` with a code only (HTTP 503). Use it to verify a connection locally and after every deploy.
