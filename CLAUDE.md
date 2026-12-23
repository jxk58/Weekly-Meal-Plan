# CLAUDE.md

Guidance for Claude Code (and humans) working in this repository.

@AGENTS.md

## Project

Weekly Meal Planner and Tracker: a personal-use household web app for weekly meal planning, food inventory (with storage location and expiration tracking), and store-grouped grocery lists.

- **Requirements baseline:** [meal_planner_prd.md](meal_planner_prd.md). Read the relevant section before building a feature. Don't edit the PRD to record new decisions.
- **Decisions log:** [DECISIONS.md](DECISIONS.md) records every decision that clarifies, changes or goes beyond the PRD (for example, how duplicate inventory names are handled). Add an entry in the same change that implements the decision. Entries are append-only: to reverse a decision, add a new entry that supersedes the old one and mark the old one `Superseded by D-NNN`. Don't rewrite or delete history.
- **Precedence:** where the two conflict, the latest accepted entry in DECISIONS.md wins over the PRD. The tech stack in particular comes from D-001 to D-003, not from PRD §7. Check the log before relying on a PRD detail.
- **Status:** Phase 1. The app shell, the database client, the core tables (`src/server/db/schema.ts`, migrations in `drizzle/`), unit, DB-backed and Playwright tests are in place. The meal planner (PRD §4.1, D-014: add, edit and delete; D-022: the week in one row, a widened day while editing, an unsaved-changes prompt and a delete confirmation), inventory CRUD (PRD §4.2, D-015) and the grocery list (PRD §4.3, D-016: add, edit, check off, remove, clear purchased, with stores managed on the Settings page) are built. The dashboard's "Expiring soon" card lists expired, expiring and long-in-fridge items (D-020); its meal plan and grocery cards are placeholders. `GET /api/meals` (filtered by `from`, `days` and `tz`) feeds the iPhone home screen widget (D-021). The Settings page has a per-device light, dark or match-device choice (D-025: `src/lib/theme.ts`, applied before paint by an inline script in the root layout). The site is an installable PWA (D-019: `src/app/manifest.ts`, icons in `src/app` and `public/icons`, and `public/sw.js`, which caches only an offline page). Update this file when the structure or commands change.

## Stack

| Layer      | Choice                                                                            |
| ---------- | --------------------------------------------------------------------------------- |
| Language   | TypeScript (strict)                                                               |
| Framework  | Next.js 16 App Router, React 19, Cache Components on                              |
| Styling    | Tailwind CSS v4, color ramps and semantic tokens in `src/app/globals.css` (D-023) |
| Mutations  | Server Actions (form-based; work without client JS)                               |
| Validation | Zod                                                                               |
| Database   | PostgreSQL on Supabase via Drizzle ORM + `postgres` (postgres.js)                 |
| Migrations | drizzle-kit (`drizzle/`)                                                          |
| Hosting    | Vercel                                                                            |
| Tooling    | Node 22+ / npm, ESLint (`eslint-config-next`), Prettier, Vitest + Testing Library |

Don't add new frameworks or major libraries (a component kit, a state manager, another ORM, a separate API server) without discussing it first and logging a decision.

**This is Next.js 16.** APIs and defaults differ from older versions, as AGENTS.md says. Before using a Next.js API, check the bundled docs in `node_modules/next/dist/docs/`, especially `01-app/01-getting-started/08-caching.md` for Cache Components.

## Layout

The frontend/backend split lives inside one Next.js app. `src/app` and `src/components` are the UI, and `src/server` is server-only code. It's one deploy.

```
src/
  app/                 # routes: page.tsx per section, layout.tsx (shared nav), api/health
    <section>/actions.ts  # Server Actions for that section (add as features land)
    <section>/*-form.tsx  # that section's client form components
  components/          # shared React components ("use client" only where needed)
  lib/                 # pure, isomorphic code: domain constants, dates, Zod schemas
  server/              # server-only: every file starts with `import "server-only"`
    env.ts             # Zod-validated env; the only place process.env is read
    db/schema.ts       # Drizzle tables/enums (relative imports only: drizzle-kit reads it)
    db/client.ts       # lazy getDb()
    services/          # business logic: plain async functions using getDb()
public/                # static files: sw.js (service worker), offline.html, icons/ (PWA icons)
drizzle/               # generated SQL migrations (commit them)
e2e/                   # Playwright end-to-end tests
drizzle.config.ts
```

Tests sit next to the code they cover, as `*.test.ts` or `*.test.tsx`.

### Layering rules

- **Pages and Server Actions stay thin.** A page reads data through a service and renders it. An action parses `FormData` with a Zod schema, calls a service, then calls `revalidatePath` or `redirect`. Neither contains queries or business rules.
- **Services own the logic.** Expiration windows, store grouping, week calculations and duplicate handling all live in `src/server/services` (or `src/lib` if the logic is pure). Services never touch `FormData`, React or Next request APIs.
- **The schema is only persistence.**
- **Server Components by default.** Add `"use client"` only for interactivity (for example, the nav's active state or an optimistic checkbox). Keep client components small, and never import `src/server` from them.
- **Cache Components:** anything per-request goes inside `<Suspense>`. That covers `searchParams`, `cookies()`, "today" and DB reads that must be fresh. Call `await connection()` before using `new Date()` or `Date.now()`. Use `"use cache"` with `cacheLife` only where staleness is acceptable. After a mutation, revalidate the affected path.

## Domain rules (from the PRD and DECISIONS.md)

- Meal types: `breakfast`, `lunch`, `dinner`. Storage locations: `fridge`, `freezer`, `pantry`, `counter`. They're defined once in `src/lib/domain.ts`, enforced in Postgres with `pgEnum`s, and checked in forms with `z.enum`.
- **Dates are calendar dates, never instants** (D-003, superseded by D-006 for the zone):
  - Store them in Postgres `date` columns (Drizzle `mode: "string"`) and pass them around as `YYYY-MM-DD` strings.
  - Use the helpers in `src/lib/dates.ts`, never `new Date(...)` arithmetic.
  - "Today" is `await getToday()` from `src/server/time.ts`. It uses the browser's zone from the `tz` cookie (set by `TimezoneCookie` in the root layout) and falls back to `APP_TIME_ZONE`. Use `await getTimezone()` to display a timestamp. Both read cookies, so call them inside `<Suspense>`.
  - Timestamps are `timestamptz`, stored in UTC.
  - Weeks run Monday to Sunday.
- Quantities are non-negative decimals (`numeric`, not float). Units are free text for now.
- An inventory item's expiration date is optional. Items without one are valid and sort last. Undated fridge items get a warning after 14 days in the fridge, or 7 if they came from the freezer, counted from the later of `dateAdded` and `locationChangedOn`. Updates set `locationChangedOn` and `previousLocation` when the location changes (D-020).
- Stores are rows in a `stores` table (seeded with Costco and Trader Joe's by migration `0001_seed_stores`), not hard-coded strings.
- Use UUID primary keys (`uuid().defaultRandom()`). Every table has `createdAt`/`updatedAt` (`timestamptz`, set by the database) and enables RLS with no policies (D-011).
- A meal slot (date + meal type) can hold several meals, listed in the order added (D-007). Inventory items with the same name are separate rows (D-008). Stores are deactivated, not deleted, and names are unique ignoring case (D-009). A grocery item needs a store but its quantity is optional (D-010).
- Invalid input returns field errors that the form re-renders, through `useActionState`. Never save bad data silently.
- The service worker (`public/sw.js`, D-019) must never cache pages, RSC payloads or data, because the data is live and shared. Every page must stay reachable from the nav, since the installed app has no back button.
- Which form is open on a page lives in the URL (for example `/meals?week=…&edit=<id>`), and saving or deleting redirects back to the plain page (D-014).

## Commands

```bash
npm install
npm run dev            # http://localhost:3000
npm run check          # lint + format:check + typecheck + test (run before calling work done)
npm run lint
npm run format         # prettier --write
npm run typecheck      # next typegen && tsc --noEmit
npm test               # vitest run (npm run test:watch for watch mode)
npm run test:e2e       # Playwright: builds, starts the app on :3100 and runs e2e/ (needs E2E_DATABASE_URL)
npm run build          # production build; catches Cache Components errors that dev may only warn about
npm run db:generate    # drizzle-kit generate: SQL migration from schema changes
npm run db:migrate     # apply migrations (uses MIGRATION_DATABASE_URL || DATABASE_URL)
```

CI (`.github/workflows/ci.yml`, D-004) runs `npm ci`, lint, format check, typecheck, tests, `npm run build` and the Playwright tests on every pull request and every push to `main`. CI must pass before a PR is merged. If you change these scripts, update the workflow in the same change.

Before you call a change done, `npm run check` and `npm run build` must both pass. For UI changes, also look at the page in a browser at desktop and phone widths.

## Database, migrations and deployment

[DEPLOYMENT.md](DEPLOYMENT.md) covers the dev and production Supabase projects, connection strings, running migrations and deploying to Vercel. Read it before you change the schema, add a migration, add an env var or touch hosting settings. The rules that matter most while coding:

- Every schema change goes through `npm run db:generate` and a committed migration in `drizzle/`. Never use `drizzle-kit push`, and never edit a migration that has already been applied.
- Vercel doesn't run migrations. A change that adds one must say so, because it has to be applied to the dev and production databases before it deploys.
- Verify a database connection with `GET /api/health`.

## Configuration and secrets

- All env vars are read through `getEnv()` in `src/server/env.ts`, which validates them with Zod. Don't read `process.env` anywhere else. `drizzle.config.ts`, `playwright.config.ts` and the `e2e/` helpers are the exceptions, because they run outside Next.
- Never expose a secret to the browser. Don't create `NEXT_PUBLIC_*` variables for anything sensitive.
- Local values go in `.env.local`, which is gitignored. Keep `.env.example` up to date with every variable name and placeholder values.
- **The repo is public.** Never commit credentials, connection strings or Supabase keys, and never print them in logs or error pages.

## Testing

- Vitest with jsdom and Testing Library, for pure logic (`src/lib`), services and synchronous components.
- Vitest can't render `async` Server Components. Keep the logic out of them, test that logic directly, and leave whole-page flows to end-to-end tests.
- End-to-end tests are Playwright specs in `e2e/` (D-013). They run against a production build on port 3100 at desktop and phone sizes, with `E2E_DATABASE_URL` pointing at a throwaway Postgres that they migrate and clear. Find elements by role and label, the way a person would. Every user-facing CRUD flow gets an e2e test.
- DB-backed service tests run against a real Postgres (local Docker or CI service container), not mocks or SQLite. They read `TEST_DATABASE_URL` and use `it.skipIf(!testDatabaseUrl)`; CI provides a Postgres service and sets it. Test files run one at a time (`fileParallelism: false`) because they share that database. Import services in tests with `vi.mock("server-only", () => ({}))` and `// @vitest-environment node`.
- Each PRD acceptance criterion you implement should have at least one test that covers it.
- Bug fixes start with a failing test.

## Code style

- TypeScript strict. No `any`; use `unknown` and narrow it. Infer types from Zod and Drizzle (`z.infer`, `$inferSelect`) instead of declaring them twice.
- Prettier handles formatting and ESLint handles correctness. Don't hand-format.
- House style (D-012), enforced by Prettier and ESLint:
  - No semicolons (Prettier `semi: false`).
  - Single quotes for strings and imports: `import {z} from 'zod'` (Prettier `singleQuote: true`). JSX attributes keep double quotes.
  - No spaces inside braces: `const {week} = await searchParams` (Prettier `bracketSpacing: false`).
  - Arrow functions, never the `function` keyword: `const addDays = (day: IsoDate, days: number): IsoDate => {...}` (ESLint `func-style`, `prefer-arrow-callback` and a `no-restricted-syntax` rule). Object and class methods are fine, and so are generators (`const gen = function* () {}`) and functions that declare a `this` parameter, since arrows have neither form.
  - React components are typed with `React.FC<Props>`: `export const Card: React.FC<CardProps> = ({title, children}) => {...}`. Declare a named props type (`type CardProps = {...}`), use `React.FC<PageProps<'/meals'>>` or `React.FC<LayoutProps<'/'>>` for pages and layouts, and plain `React.FC` for components without props. Async Server Components use it too. No import is needed for `React`. ESLint rejects an untyped PascalCase arrow function in a `.tsx` file.
  - Next.js files that need a default export (pages, layouts) declare the component as a `const` and end with `export default Name`. Route handlers use `export const GET = async () => {...}`.
- Use the `@/` import alias inside `src/`, except in `src/server/db/schema.ts`.
- Prefer small, explicit functions over clever abstractions. This is a small personal app, so don't build for scale it doesn't need, but keep the layering clean so P1/P2 features (recipes, suggestions) slot in.
- Colors come only from the semantic tokens (`bg-surface`, `text-muted`, `border-danger`, ...), which point at the ramps in `src/app/globals.css` with `light-dark()` (D-023, D-025; green palette per D-026). Don't use Tailwind's `dark:` variant, which ignores the Settings choice. Tailwind's default palette is turned off, and `src/app/theme.test.ts` rejects raw colors and checks the hex copies in `src/lib/app.ts`, `public/offline.html` and `src/app/icon.svg`.
- Name things after the PRD's entities: `mealPlanEntries`, `inventoryItems`, `groceryItems`, `stores` (tables), and singular names for types.
- UI must work at phone width. Use semantic HTML and give forms real `<label>`s.

## Git workflow

- `main` is always deployable. Work on short-lived feature branches (`feat/inventory-crud`, `fix/expiry-sort`) and merge through a PR.
- Commits are small and focused, with an imperative subject line (`Add grocery store grouping`).
- A schema change and its migration go in the same commit.
- A change that implements a new decision includes its DECISIONS.md entry.
- Don't commit `.env.local`, `node_modules/`, `.next/` or editor files. Keep `.gitignore` current.
