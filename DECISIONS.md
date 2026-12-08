# Decisions Log

This file records decisions that clarify, change or go beyond [meal_planner_prd.md](meal_planner_prd.md). The PRD stays as the original baseline. When the two conflict, the latest accepted decision here wins.

## Rules

- **Append-only.** Add new entries at the bottom with the next ID (`D-001`, `D-002`, ...).
- **Never rewrite history.** To reverse or revise a decision, add a new entry. Then change the old entry's status to `Superseded by D-NNN`, and change nothing else in it.
- **One decision per entry.** Keep each entry short and specific enough to implement and test.
- **Land it with the code.** Commit the entry in the same change that implements it.

## Template

```markdown
### D-NNN: <short title>

- **Date:** YYYY-MM-DD
- **Status:** Proposed | Accepted | Superseded by D-NNN
- **PRD reference:** §<section> (or "New")

**Context:** What question or gap prompted this.

**Decision:** What we decided.

**Consequences:** What this affects (models, migrations, UI, tests) and any trade-offs.
```

---

## Decisions

### D-001: Full-stack TypeScript with Next.js instead of Python/FastAPI

- **Date:** 2026-11-17
- **Status:** Accepted
- **PRD reference:** §7 (Technical Architecture), header "Primary Stack"

**Context:** The PRD specifies Python, FastAPI, Jinja2, SQLAlchemy and Alembic. We want to work in TypeScript and React. Almost no app code existed yet, so switching was cheap. The Python app also needed custom entrypoint work to deploy on Vercel. Two options were considered: a React SPA in front of a FastAPI JSON API, or full-stack Next.js. A Python scaffold (FastAPI + Jinja/HTMX, with uv, ruff, mypy and pytest) was built first and closed without merging; see PRs #1 and #2.

**Decision:** Build the whole app in Next.js (App Router, React, TypeScript). Server Components render pages, Server Actions handle form mutations, and the database stays Supabase Postgres, accessed through Drizzle ORM with Zod validation. A React SPA plus FastAPI was rejected: for a single-user CRUD app it means two languages, two deploys, and an API contract to keep in sync.

**Consequences:** PRD §7's stack and folder structure no longer apply; see CLAUDE.md for the new layout. The split between UI and server code is kept inside one app (`src/app` and `src/components` vs. `src/server`). Vercel deploys Next.js without configuration. The PRD's functional requirements are unchanged. If a native or other client is ever needed, add Route Handlers on top of the services.

### D-002: TypeScript tooling: Node 22+, npm, ESLint, Prettier, Vitest

- **Date:** 2026-11-17
- **Status:** Accepted
- **PRD reference:** New

**Context:** The PRD doesn't specify development tooling, and D-001 moves the project to TypeScript.

**Decision:** Use Node 22 or later (enforced by `engines` in `package.json`; local development is on the current LTS) with npm and a committed `package-lock.json`. Lint with ESLint (`eslint-config-next`) and format with Prettier, with `eslint-config-prettier` so they don't conflict. Run unit tests with Vitest in jsdom with Testing Library. Use drizzle-kit for migrations. Wrap everything in one script, `npm run check`, which runs lint, format check, typecheck and tests.

**Consequences:** CI is added in its own change, running `npm ci`, `npm run check` and `npm run build`. Playwright end-to-end tests come when the first CRUD flow lands, because Vitest can't render async Server Components. drizzle-kit pulls in a deprecated esbuild loader with a moderate dev-server advisory. It only affects the CLI on a developer machine and nothing deployed, so we accept it until drizzle-kit drops the loader.

### D-003: Calendar dates as `YYYY-MM-DD` strings, "today" from a configured time zone

- **Date:** 2026-11-17
- **Status:** Superseded by D-006
- **PRD reference:** §4.1, §4.2, §5 ("Store dates in appropriate database date fields")

**Context:** Meal dates and expiration dates are calendar days, not moments in time. JavaScript `Date` objects carry a time zone, so a date can shift by a day between the server (UTC on Vercel) and the browser. "Today" also depends on where the household is, not on where the server runs.

**Decision:** Store dates in Postgres `date` columns, using Drizzle's string mode. Pass them through the app as `YYYY-MM-DD` strings, and do all date math with the helpers in `src/lib/dates.ts`. Weeks run Monday to Sunday. "Today" is computed per request in the `APP_TIME_ZONE` env var (an IANA zone, default `UTC`).

**Consequences:** Set `APP_TIME_ZONE` in Vercel to the household's zone. Pages that depend on "today" render per request, inside `<Suspense>` with `connection()`. Timestamps for auditing, if ever needed, use `timestamptz` and are separate from these calendar dates.

### D-004: Continuous integration with GitHub Actions for the Next.js app

- **Date:** 2026-11-17
- **Status:** Accepted
- **PRD reference:** New (the PRD doesn't cover CI)

**Context:** The checks in D-002 only run when someone remembers to run them locally. `main` must stay deployable, so PRs need an automatic gate.

**Decision:** Add one workflow, `.github/workflows/ci.yml`, triggered on every pull request and on pushes to `main`. A single job sets up Node (`lts/*`, with the npm cache) and runs `npm ci`, then lint, format check, typecheck, tests and `next build`. The build is included because Cache Components and prerendering errors only show up there. Newer pushes to the same branch cancel older runs. The workflow token gets only `contents: read`. Actions are pinned to commit SHAs with the version tag in a comment.

**Consequences:** CI must pass before a PR is merged. `npm ci` fails if `package-lock.json` is out of sync with `package.json`, so lockfile changes must be committed. When DB-backed tests arrive, add a Postgres service container to the same job (a placeholder comment marks the spot). Pinned action SHAs need occasional manual bumps.

### D-005: Supabase connection strings, driver settings and a DB health check

- **Date:** 2026-12-08
- **Status:** Accepted
- **PRD reference:** §7 (data storage); builds on D-001 and D-004

**Context:** Supabase offers three connection strings: direct (`db.<ref>.supabase.co:5432`), session pooler (`<pooler-host>:5432`) and transaction pooler (`<pooler-host>:6543`). The direct host is IPv6-only unless the project buys the IPv4 add-on. The transaction pooler suits serverless but doesn't support prepared statements, and postgres.js prepares them by default. Nothing in the app checked that a configured database is actually reachable.

**Decision:** `DATABASE_URL` is the transaction pooler string with `?sslmode=require`, and `getDb()` passes `prepare: false` to postgres.js. `MIGRATION_DATABASE_URL` is the session pooler string, which works over IPv4 and keeps session semantics for drizzle-kit. `GET /api/health` runs `select 1` through `checkDatabase()` in `src/server/services/health.ts` and reports `ok`, `not_configured` or `error` (HTTP 503) with only an error code, never the driver message, since that can contain connection details. CI runs a `postgres:17-alpine` service container and passes `TEST_DATABASE_URL` to the tests, which DB-backed tests use and skip without.

**Consequences:** Setup steps live in README.md under "Connecting to Supabase". `/api/health` is unauthenticated, so it must keep exposing nothing beyond a status and an error code; it also wakes the database on every call. If the project later moves to Supabase's dedicated pooler or the direct connection, `prepare: false` can be revisited.

### D-006: "Today" comes from the browser's time zone, sent in a cookie

- **Date:** 2026-12-08
- **Status:** Accepted
- **PRD reference:** §4.1, §4.2, §5; supersedes D-003

**Context:** D-003 computes "today" in one fixed zone, `APP_TIME_ZONE`. That is wrong whenever the person using the app is somewhere else, for example after travel, and it has to be set by hand on every deployment. Formatting dates only in the browser would fix display, but server logic such as "this week" or "expiring soon" would still use the fixed zone, and client-only formatting can flash or cause hydration mismatches.

**Decision:** Everything in D-003 about calendar dates still holds: meal and expiration dates are Postgres `date` columns in Drizzle's string mode, passed around as `YYYY-MM-DD` strings, with all date math in `src/lib/dates.ts`, and weeks run Monday to Sunday. Timestamps, if any, are `timestamptz` (stored as UTC). What changes is the zone used for "today": a client component in the root layout (`TimezoneCookie`) writes the browser's IANA zone (`Intl.DateTimeFormat().resolvedOptions().timeZone`) to a `tz` cookie on every full page load (`Path=/`, one year, `SameSite=Lax`, `Secure` on HTTPS, not `HttpOnly` because the browser writes it). If the value changed, it calls `router.refresh()` so the page re-renders in the new zone. The server reads the cookie through `getTimezone()` in `src/server/time.ts`, validates it as an IANA zone with `isValidTimezone()`, and falls back to `APP_TIME_ZONE` (default `UTC`) when it is missing or invalid. `getToday()` returns today's date in that zone. Displayed timestamps use the same zone.

**Consequences:** `APP_TIME_ZONE` becomes only a fallback, still worth setting to the household's usual zone. On the very first visit, or right after a zone change, the server renders once in the fallback zone and the page then refreshes itself. Anything that reads the zone reads cookies, so it must sit inside `<Suspense>`; the static shell is unaffected. Two devices in different zones can disagree about "today" near midnight. The cookie is not a secret, but its value is untrusted input, so it is always validated before use.

### D-012: House code style: no semicolons, single quotes, no brace spacing, arrow functions, `React.FC`

- **Date:** 2026-12-08
- **Status:** Accepted
- **PRD reference:** New (the PRD doesn't cover code style); builds on D-002

**Context:** D-002 adopted Prettier and ESLint with their defaults. The owner prefers TypeScript without semicolons, with single quotes, without spaces inside braces, with arrow functions rather than the `function` keyword, and with components typed as `React.FC<Props>`. Left as a preference, this drifts; enforced by tooling, it can't.

**Decision:** Set Prettier `semi: false`, `singleQuote: true` and `bracketSpacing: false` in `.prettierrc.json`. Single quotes apply to all strings, not only imports, because Prettier has no import-only option; JSX attributes keep double quotes (Prettier's `jsxSingleQuote` default). In `eslint.config.mjs`, turn on `func-style: ['error', 'expression']`, `prefer-arrow-callback`, and a `no-restricted-syntax` rule that rejects `function` expressions except object and class methods, getters, setters, generators and functions with an explicit `this` parameter (arrows can't bind `this`). React components are typed `const Name: React.FC<Props> = ({...}) => ...`, with a named `Props` type for their own props (`type CardProps = {...}`), Next's generated `PageProps<'/route'>` and `LayoutProps<'/route'>` for pages and layouts, and plain `React.FC` when there are no props. `React` is the global type namespace from `@types/react`, so no import is needed. A second `no-restricted-syntax` selector, for `.tsx` files only, rejects a PascalCase arrow function without a type annotation. Next.js default exports (pages, layouts) become `const Name = (...) => {...}` followed by `export default Name`. Reformat the whole codebase in the same change.

**Consequences:** `npm run check` and CI fail on code that breaks the style; `npm run format` and `eslint --fix` repair most of it. The reformat touches nearly every file, so branches opened before it will conflict; rebase them onto it and run `npm run format` rather than resolving whitespace by hand. Arrow `const`s aren't hoisted, so a helper must be defined before it is called at module load time (calls inside other functions are fine). Generator functions keep the `function*` form because there is no arrow generator. IDs D-007 to D-011 are reserved for the core schema branch, which was in flight when this entry was written.
