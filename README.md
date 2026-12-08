# Weekly Meal Plan

A personal household app for weekly meal planning, food inventory (with expiration tracking) and store-grouped grocery lists. It's built with Next.js (TypeScript, React), Drizzle ORM and PostgreSQL (Supabase), and deployed on Vercel.

- Requirements: [meal_planner_prd.md](meal_planner_prd.md)
- Decisions since the PRD (including the stack change): [DECISIONS.md](DECISIONS.md)
- Conventions: [CLAUDE.md](CLAUDE.md)

## Quickstart

Requires Node 22+.

```bash
npm install
cp .env.example .env.local    # then fill in DATABASE_URL and APP_TIME_ZONE
npm run dev
```

Open http://localhost:3000.

## Databases

There are two Supabase projects (D-017):

- **`weekly-meal-plan`** is production. Only Vercel's Production environment uses it.
- **`weekly-meal-plan-dev`** is for development and previews. Your `.env.local` and Vercel's Preview and Development environments use it.

Never point `.env.local` at production for day-to-day work. When a change adds a migration, run `npm run db:migrate` against dev first. Then, before deploying that change to production, run it once more with `MIGRATION_DATABASE_URL` set to the production session pooler string (for example in your shell for that one command), and check `/api/health` on the production deployment afterwards.

## Connecting to Supabase

These steps use the dev project for `.env.local`. Use the same steps to get the production strings.

1. In the Supabase dashboard, open the project and click **Connect**.
2. Copy the **Transaction pooler** string (port 6543). Its user is `postgres.<project-ref>`. Put in your database password and add `?sslmode=require` to the end. That's `DATABASE_URL`.
3. Copy the **Session pooler** string (same host, port 5432), with the same password and `?sslmode=require`. That's `MIGRATION_DATABASE_URL`. Skip the "Direct connection" (`db.<project-ref>.supabase.co`): it's IPv6-only unless the project has the IPv4 add-on, so it fails from most home networks and from Vercel.
4. Put both in `.env.local`, plus `APP_TIME_ZONE` (for example `America/Los_Angeles`). The app uses your browser's time zone for "today", and this is only the fallback for a first visit.
5. Run `npm run db:migrate` to create the tables and seed the stores. It connects through `MIGRATION_DATABASE_URL`. Run it again whenever a change adds a migration in `drizzle/`, before deploying that change.
6. Run `npm run dev` and open http://localhost:3000/api/health. A working connection returns `"database": { "status": "ok", ... }`. A failure returns HTTP 503 with an error code only, for example `28P01` (wrong password), `ENOTFOUND` (wrong host), `TIMEOUT` or `CONNECT_TIMEOUT` (network or IPv6 problem).
7. On Vercel, set `DATABASE_URL` per environment: the production project's transaction pooler string for Production, and the dev project's for Preview and Development. Set `APP_TIME_ZONE` too. A changed variable only reaches new deployments, so redeploy and check `/api/health` on the deployment.

If the password contains characters such as `@`, `:`, `/` or `#`, percent-encode them in the URL, or reset the password to letters and digits.

## Checks

```bash
npm run check    # lint, format check, typecheck, tests
npm run build
```

DB-backed tests run when `TEST_DATABASE_URL` points at a throwaway Postgres (CI provides one) and are skipped otherwise.
