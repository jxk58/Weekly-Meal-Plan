# Weekly Meal Plan

A personal household app for weekly meal planning, food inventory (with expiration tracking) and store-grouped grocery lists. It's built with Next.js (TypeScript, React), Drizzle ORM and PostgreSQL (Supabase), and deployed on Vercel.

- Requirements: [meal_planner_prd.md](meal_planner_prd.md)
- Decisions since the PRD (including the stack change): [DECISIONS.md](DECISIONS.md)
- Conventions: [CLAUDE.md](CLAUDE.md)
- Databases, migrations and deployment: [DEPLOYMENT.md](DEPLOYMENT.md)

## Quickstart

Requires Node 22+.

```bash
npm install
cp .env.example .env.local    # then fill in DATABASE_URL and APP_TIME_ZONE
npm run dev
```

Open http://localhost:3000.

## Databases and deployment

Development uses its own Supabase project, separate from production (D-017). To connect `.env.local` to it, run migrations, or deploy to Vercel, follow [DEPLOYMENT.md](DEPLOYMENT.md).

## Checks

```bash
npm run check    # lint, format check, typecheck, tests
npm run build
```

DB-backed tests run when `TEST_DATABASE_URL` points at a throwaway Postgres (CI provides one) and are skipped otherwise.

End-to-end tests build the app, start it on port 3100 and drive it in Chromium at desktop and phone sizes. They need their own throwaway Postgres, which they migrate and clear, so never point `E2E_DATABASE_URL` at Supabase:

```bash
npx playwright install chromium    # once
E2E_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/meal_planner_e2e npm run test:e2e
```
