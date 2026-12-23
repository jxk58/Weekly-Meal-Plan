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

### D-007: A meal slot can hold several meals

- **Date:** 2026-12-08
- **Status:** Accepted
- **PRD reference:** §4.1, §5 (MealPlanEntry)

**Context:** The PRD gives each day breakfast, lunch and dinner "slots" but doesn't say whether a slot holds one meal or several. A unique rule on date and meal type would make "add to a filled slot" an edit; without one, a slot can list several dishes.

**Decision:** Each `meal_plan_entries` row is one meal. Several rows can share the same `date` and `meal_type`, and the planner lists them in the order they were added (`created_at`, then `id`). There is a plain (non-unique) index on `(date, meal_type)` for the week view.

**Consequences:** Adding a meal never replaces another; editing and deleting work per row. Adding a one-per-slot rule later would need a migration that resolves existing duplicates first.

### D-008: Inventory items with the same name are separate records

- **Date:** 2026-12-08
- **Status:** Accepted
- **PRD reference:** §5 ("Define how inventory entries with duplicate item names are handled")

**Context:** The same food is often held in several places or bought on different days, for example one carton of milk that expires Friday and another that expires next week. Merging by name would lose the separate location and expiration date.

**Decision:** Allow duplicate names. Each `inventory_items` row is one batch with its own quantity, location and expiration date, and there is no uniqueness rule on `name`. The database doesn't merge or reject duplicates.

**Consequences:** Lists show each batch on its own row, so expiration highlighting stays accurate per batch. If merging or a "you already have this" hint is wanted later, it belongs in the service or UI, not in a constraint.

### D-009: Stores are deactivated, not deleted, and names are unique ignoring case

- **Date:** 2026-12-08
- **Status:** Accepted
- **PRD reference:** §4.3, §5 (Store, GroceryItem)

**Context:** Grocery items point at a store, and the PRD gives stores an "active status". Deleting a store would orphan or delete its items. "Costco" and "costco" shouldn't become two stores.

**Decision:** `grocery_items.store_id` is a required foreign key to `stores` with `ON DELETE RESTRICT`. Retiring a store means setting `active = false`. Store names are unique by `lower(name)`. Costco and Trader Joe's are seeded by migration `0001_seed_stores`, which skips names that already exist, so the seed reaches Supabase through the normal `db:migrate` step.

**Consequences:** Forms offer only active stores, but existing items keep showing under an inactive store until they're purchased or removed. A store can only be deleted once it has no grocery items.

### D-010: Field rules for quantities, units and names

- **Date:** 2026-12-08
- **Status:** Accepted
- **PRD reference:** §5 ("Validate quantities and required fields"), §6 (Data integrity)

**Context:** The PRD asks for validated quantities and required fields but doesn't say which fields are required or how precise quantities are.

**Decision:** Quantities are `numeric(10, 3)` with a `>= 0` check: an inventory item's quantity is required, a grocery item's is optional ("bananas" with no count is fine). Units are optional free text. Names (meal, inventory, grocery, store) are required, and a check rejects blank or whitespace-only values. An inventory item's `date_added` is required and has no database default, because "today" is the household's calendar day (D-003 and its successors), not the database server's, so the service supplies it; its expiration date is optional. Every table has `created_at` and `updated_at` (`timestamptz`, UTC, `DEFAULT now()`), and Drizzle sets `updated_at = now()` on each update.

**Consequences:** Drizzle returns `numeric` values as strings (`"1.500"`), so forms and display format them. Zod schemas should mirror these rules so users get field errors before the database ever rejects a row.

### D-011: Row level security on, with no policies, for every table

- **Date:** 2026-12-08
- **Status:** Accepted
- **PRD reference:** §6 (Privacy); builds on D-005

**Context:** Supabase exposes tables in the `public` schema through its Data API, and the `anon` key that reaches that API is not treated as secret. Without row level security, anyone with the project URL and that key could read or change household data, bypassing the app.

**Decision:** Every table is declared with `.enableRLS()`, so its migration runs `ENABLE ROW LEVEL SECURITY`, and no policies are added. The app connects as the `postgres` role, which owns the tables and isn't restricted by RLS, so it keeps full access. The Data API roles (`anon`, `authenticated`) get no rows.

**Consequences:** New tables must call `.enableRLS()` too. If the app ever uses the Supabase client or Supabase Auth, it will need explicit policies.

### D-012: House code style: no semicolons, single quotes, no brace spacing, arrow functions, `React.FC`

- **Date:** 2026-12-08
- **Status:** Accepted
- **PRD reference:** New (the PRD doesn't cover code style); builds on D-002

**Context:** D-002 adopted Prettier and ESLint with their defaults. The owner prefers TypeScript without semicolons, with single quotes, without spaces inside braces, with arrow functions rather than the `function` keyword, and with components typed as `React.FC<Props>`. Left as a preference, this drifts; enforced by tooling, it can't.

**Decision:** Set Prettier `semi: false`, `singleQuote: true` and `bracketSpacing: false` in `.prettierrc.json`. Single quotes apply to all strings, not only imports, because Prettier has no import-only option; JSX attributes keep double quotes (Prettier's `jsxSingleQuote` default). In `eslint.config.mjs`, turn on `func-style: ['error', 'expression']`, `prefer-arrow-callback`, and a `no-restricted-syntax` rule that rejects `function` expressions except object and class methods, getters, setters, generators and functions with an explicit `this` parameter (arrows can't bind `this`). React components are typed `const Name: React.FC<Props> = ({...}) => ...`, with a named `Props` type for their own props (`type CardProps = {...}`), Next's generated `PageProps<'/route'>` and `LayoutProps<'/route'>` for pages and layouts, and plain `React.FC` when there are no props. `React` is the global type namespace from `@types/react`, so no import is needed. A second `no-restricted-syntax` selector, for `.tsx` files only, rejects a PascalCase arrow function without a type annotation. Next.js default exports (pages, layouts) become `const Name = (...) => {...}` followed by `export default Name`. Reformat the whole codebase in the same change.

**Consequences:** `npm run check` and CI fail on code that breaks the style; `npm run format` and `eslint --fix` repair most of it. The reformat touches nearly every file, so branches opened before it will conflict; rebase them onto it and run `npm run format` rather than resolving whitespace by hand. Arrow `const`s aren't hoisted, so a helper must be defined before it is called at module load time (calls inside other functions are fine). Generator functions keep the `function*` form because there is no arrow generator. IDs D-007 to D-011 are reserved for the core schema branch, which was in flight when this entry was written.

### D-013: Playwright end-to-end tests against a production build and a throwaway Postgres

- **Date:** 2026-12-08
- **Status:** Accepted
- **PRD reference:** §4.1 acceptance criteria; builds on D-002 and D-004

**Context:** D-002 deferred Playwright until the first CRUD flow. The meal planner is that flow. Its acceptance criteria ("remain associated with the correct date and meal type after refreshing", "navigate to another week without losing saved plans") are page-level behavior that Vitest can't exercise, because Vitest can't render async Server Components.

**Decision:** Add `@playwright/test` with specs in `e2e/` and `npm run test:e2e`. `playwright.config.ts` starts a production server (`next build` then `next start` locally; only `next start` in CI, after the build step) on port 3100 and runs every spec in Chromium at a desktop size and a phone size (Pixel 7). Tests need `E2E_DATABASE_URL`, a throwaway Postgres: the config refuses to start without it and never falls back to `DATABASE_URL`, so a run can't write to Supabase. A global setup applies the committed migrations, and each spec clears the tables it uses before each test. Tests run one at a time (one worker) because they share the database. CI installs Chromium and runs the suite after the build, against the same Postgres service the DB-backed Vitest tests use. Like `drizzle.config.ts`, the Playwright config and helpers read `process.env` directly because they run outside Next. Vitest now runs test files one at a time too (`fileParallelism: false`), because its DB-backed files share `TEST_DATABASE_URL` and clear the same tables.

**Consequences:** CI takes longer (browser install plus a server start). Specs find elements by role and accessible name, so accessible labels are part of what they test. New user-facing flows add specs here.

### D-014: Meal planner forms open from the URL, with length limits on meal text

- **Date:** 2026-12-08
- **Status:** Accepted; its form layout and "no delete confirmation" are amended by D-022
- **PRD reference:** §4.1; builds on D-007 and D-010

**Context:** PRD §4.1 asks for add, edit and delete in the week view but says nothing about how the forms appear or how long a meal name or note can be. The week view has 21 slots, so a form in every slot would crowd the page, especially on a phone.

**Decision:** Each slot shows its meals with an "Edit" link and a "+ Add" link. Which form is open is part of the URL: `/meals?week=<monday>&add=<meal type>&day=<date>` opens the add form in that slot, and `&edit=<id>` swaps that meal for its edit form, which also holds a separate "Delete meal" button. Adding fixes the date and meal type to the slot; editing can change the name, notes, date and meal type, so a meal can move to another slot or week. The forms are client components that post to Server Actions through `useActionState`. Invalid input re-renders the form with field errors and what the user typed. A successful save or delete revalidates `/meals` and redirects to the plain week URL of the meal's date, which closes the form. Saving a meal that was deleted elsewhere shows a form error; deleting one that's already gone just returns to the week. Moving a meal keeps its place in the order added (`created_at`, D-007), so it can appear above meals that were in its new slot first. Meal names are 1 to 200 characters after trimming, and notes are at most 2,000 characters, with blank notes stored as `NULL`; these limits live in the Zod schema and in `maxLength`, not in the database. Dates are limited to years 0001 to 9998, so every week of the planner is a valid Postgres date range.

**Consequences:** The open form survives a refresh and can be bookmarked or shared, and Back closes it. The forms post without client JS, but the week view itself streams inside `<Suspense>` (Cache Components), which needs JS to reveal, so the page as a whole still needs JavaScript. Deleting has no confirmation step; it is one deliberate click inside the edit form. Changing the length limits later is a code change, not a migration.

### D-016: How the grocery list shows, checks off, edits and clears items

- **Date:** 2026-12-08
- **Status:** Accepted
- **PRD reference:** §4.3; builds on D-009 and D-010

**Context:** The PRD asks for items grouped by store, a way to check items off, edit and remove them, and "configurable" stores, and says unchecked items stay until purchased or removed. It doesn't say what happens to checked items, how stores are configured from the app, or how an item on a retired store is edited.

**Decision:** The Groceries page (`/grocery`, labelled "Groceries" in the nav) lists one section per store that has items, in store name order (ignoring case). Inside a section, items still to buy come first and purchased ones follow, each in the order they were added. Checking an item off marks it `purchased` and keeps it on the list, struck through, so a mistaken tap can be undone. A "Clear purchased items" button deletes every purchased item at once and never touches unpurchased ones. Editing happens on its own page, `/grocery/edit?id=<uuid>`, which returns to the list on save. It uses a query parameter rather than an `[id]` segment. When this was built, an unknown dynamic segment made the nav's `usePathname()` block prerendering under Cache Components. The inventory change has since wrapped the nav in `<Suspense>`, so either form works now. Stores change rarely, so they are managed on a separate Settings page (`/settings`, its own nav tab) rather than on the grocery list: add a store (names unique ignoring case, per D-009) or deactivate and reactivate one. There is no rename or delete in the UI. New items can only go to an active store. An item already on a deactivated store keeps it and can still be edited there, so its form lists that store too, marked "(inactive)", but it can't be moved onto another inactive store.

**Consequences:** Purchased items accumulate until cleared, so the list needs that button to stay short. A store with no items doesn't get a section, so the Settings page is where empty or inactive stores are visible. Store changes revalidate both `/settings` and `/grocery`. Settings is the place for other household preferences later. Renaming a store, or deleting an unused one, is left for later. The Playwright setup CLAUDE.md asks for with the first CRUD flow is being added on the meal planner branch, so grocery end-to-end specs follow once that merges. Until then the grocery flows are checked by hand in a browser, and the service and form rules have Vitest tests.

### D-017: Separate Supabase projects for production and for development and previews

- **Date:** 2026-12-08
- **Status:** Accepted
- **PRD reference:** §6 (Data integrity); builds on D-005

**Context:** Local development, Vercel preview deployments and migrations all used the one Supabase project that holds the household's real data. A bad migration, a test or a preview build of an unfinished branch could change or wipe real meal plans.

**Decision:** Use two Supabase projects on the free plan, in the same region (`us-west-2`). `weekly-meal-plan` is production and is used only by Vercel's Production environment. `weekly-meal-plan-dev` is used by local development (`.env.local`) and by Vercel's Preview and Development environments. Each Vercel environment has its own `DATABASE_URL`. Every migration runs on the dev project first, and on production just before the change that needs it is deployed. CI keeps its own throwaway Postgres (D-004). Supabase Branching (a database per PR) is a paid feature and more than a personal app needs.

**Consequences:** The dev database has no real data, so previews show empty lists until someone adds test data there. Running a migration on production means pointing `MIGRATION_DATABASE_URL` at the production session pooler for that one command, so keep the production strings out of `.env.local` day to day. The free plan allows two active projects, so this uses the whole allowance. IDs D-013 to D-016 are reserved for the feature branches that were in flight when this entry was written.

### D-015: Inventory list: "expiring soon" is three days, grouped by location, hard delete

- **Date:** 2026-12-08
- **Status:** Accepted
- **PRD reference:** §4.2 (highlight items approaching expiration, filter or group by location, remove items)

**Context:** The PRD asks to highlight items "approaching expiration" without saying how close that is, to "filter or group" by location without choosing one, and to "remove" items without saying whether removal keeps a record.

**Decision:** An item is _expired_ when its expiration date is before today and _expiring soon_ when it falls between today and three days from today, inclusive (`EXPIRING_SOON_DAYS` in `src/lib/inventory.ts`). "Today" is the household's calendar day from D-006. The inventory page both groups and filters: it shows one card per location in the order fridge, freezer, pantry, counter, and `?location=` narrows it to one. Within a group, items sort by expiration date with undated items last, then by name ignoring case; `?sort=name` sorts by name first. Removing an item deletes the row. It asks for confirmation when JavaScript is available. Form limits on top of D-010: names up to 200 characters, units up to 50, quantities below 10,000,000 with at most three decimals, and dates between 1900-01-01 and 2999-12-31. An expiration date may be earlier than the date added, so stock that had already expired can be recorded.

**Consequences:** The three-day window is a constant, so changing it, or making it a setting later, touches one place. Deleted items leave no history, so waste tracking (PRD §9) would need a status column or a log table instead of a delete. The dashboard's "expiring soon" card (§4.4) should reuse `expirationStatus()` so both pages agree. D-013 and D-014 are reserved for the meal planner branch, which was in flight when this entry was written.

### D-018: No query pipelining and a query timeout on the transaction pooler

- **Date:** 2026-12-09
- **Status:** Accepted
- **PRD reference:** §7 (data storage); builds on D-005

**Context:** After the first deploy with data pages, production pages showed only their loading placeholders. postgres.js pipelines queries that run at the same time on one connection, and the grocery page runs two with `Promise.all`. Supabase's transaction pooler (port 6543) accepts pipelined queries but never answers them, so that connection hung. With `max: 1`, every later query in the same function instance queued behind it, so every data page hung until Vercel's 300-second timeout. The postgres.js README documents this for Supavisor before 2.10. The session pooler (port 5432) and CI's plain Postgres don't have the problem, so CI never caught it.

**Decision:** `getDb()` passes `max_pipeline: 1` to postgres.js. Queries that run at the same time wait their turn on the one connection instead of being pipelined, so services and pages may keep using `Promise.all`. It also sets `connect_timeout: 10` and `query_timeout: 15` (seconds): a query the pooler never answers rejects with `QUERY_TIMEOUT` and the connection is replaced, so a page shows an error instead of loading forever. The options live in `CLIENT_OPTIONS` in `src/server/db/client.ts`, with a unit test.

**Consequences:** Concurrent queries in one request run one after another, a few milliseconds each at this app's size. A query that legitimately takes longer than 15 seconds fails, which no query here should. `max_pipeline` can go back to the default once Supabase runs Supavisor 2.10 or later and that has been checked against port 6543.

### D-019: Installable web app with a service worker that caches only an offline page

- **Date:** 2026-12-12
- **Status:** Accepted; its icon color is amended by D-023
- **PRD reference:** New; builds on §6 (works on a phone) and D-001

**Context:** The household wants the app on their phones' home screens, opening full screen like an app. The options were an installable web app (PWA), a store app that wraps the site (Capacitor) or a separate native app. The data is live from the database and shared by the household, so a copy cached on a phone could show a meal plan or grocery list that someone has since changed.

**Decision:** Make the site an installable PWA, with no new dependencies. `src/app/manifest.ts` serves `/manifest.webmanifest` with `display: standalone`, `start_url` and `scope` of `/`, 192 and 512 pixel icons, a maskable 512 pixel icon and shortcuts to Meals, Inventory and Groceries. Name, short name ("Meals"), description and colors live in `src/lib/app.ts`. The theme color matches the header (`--surface`) in light and dark mode. For iPhone, `app/apple-icon.png` (180 pixels, no transparency) is the home screen icon and the root layout's metadata sets the `apple-mobile-web-app-*` tags. The icons are a white plate, fork and knife on the accent green; `src/app/icon.svg` is the source, and the PNGs and `favicon.ico` were rendered from it (the maskable and Apple icons without its rounded corners). A hand-written `public/sw.js`, registered by `ServiceWorkerRegistration` in the root layout, precaches only `public/offline.html`. It answers full page loads (GET navigations) from the network, using navigation preload, and shows the offline page only when the network fails. It never caches pages, RSC payloads, Server Action responses or other data, and it ignores every other request. `next.config.ts` serves `/sw.js` with `Cache-Control: no-cache, no-store, must-revalidate` so a fix reaches installed apps on their next load.

**Consequences:** The app doesn't work offline: without a connection it shows "You're offline" with a button to try again. Real offline use (reading a cached grocery list in the store) would need a caching strategy and a decision on staleness, and would supersede this entry. Push notifications (for example, for expiring food) would need VAPID keys, a subscriptions table and iOS 16.4 or later, and are left for later. Changing `offline.html` needs a bump of `OFFLINE_CACHE` in `sw.js`. Installing needs HTTPS, which Vercel provides; `localhost` counts as secure for testing. On iPhone the app is installed from Safari's Share menu with "Add to Home Screen", since iOS shows no install prompt. Standalone apps have no browser back button, so every page must stay reachable from the nav. e2e tests (`e2e/pwa.spec.ts`) check the manifest, icons, tags, Chromium's installability check, the cache contents and the offline page.

### D-020: Dashboard "Expiring soon" card, and a warning for undated fridge items after two weeks (one week out of the freezer)

- **Date:** 2026-12-12
- **Status:** Accepted
- **PRD reference:** §4.4 ("quick access to inventory items approaching expiration"); builds on D-006 and D-015

**Context:** The dashboard's "Expiring soon" card was a placeholder. The household also wants to know about leftovers and other fridge items that have no expiration date but have sat in the fridge too long. The PRD has no such rule, and inventory items only recorded the date they were added, so an item moved from the freezer to the fridge would look as old as the day it was frozen.

**Decision:** An item needs attention when it is expired or expiring soon (`expirationStatus()`, the three-day window from D-015), or when it is in the fridge, has no expiration date and has been there 14 days or more (`FRIDGE_WARNING_DAYS` in `src/lib/inventory.ts`), or 7 days or more if it moved there from the freezer (`THAWED_WARNING_DAYS`), because thawed food keeps for less time. "Today" is the browser's calendar day (D-006). Two nullable columns (migration `0002`) record an item's last move: `location_changed_on`, the day it moved, and `previous_location`, where it came from. `updateInventoryItem` sets both only when the location changes, so moving an item into the fridge restarts its clock and editing other fields doesn't. The day an item arrived where it is now is the later of `location_changed_on` and `date_added`, so existing rows need no backfill and editing the date added still resets it. An item counts as thawed only while that move is later than its date added; an item recorded again after the move gets the usual two weeks. Expiration wins over fridge age: an undated item can only get the fridge warning. The inventory list shows that warning in amber ("In the fridge 15 days, no expiration date", or "Out of the freezer 8 days, no expiration date") in place of "No expiration date". The dashboard card lists every item that needs attention across all locations, expired first, then expiring soon (each by expiration date), then long in the fridge (longest first), each with its location and status and a link to edit it, plus a "View inventory" link. The list and the card share `inventoryAlert()` and `statusLabel()`, so they always agree. Inventory changes now revalidate `/` as well as `/inventory`.

**Consequences:** Vercel doesn't run migrations, so `0002_add_inventory_location_changed_on` must be applied to the dev and production databases before this deploys. Moves made before the migration aren't known, so those items count from their date added, with the two-week window, until they move again. Fourteen and seven days are constants, like the three-day window, so changing it or making it a setting later touches one place. The card has no limit on how many items it shows, which suits a household's inventory.

### D-021: A filtered meals collection, `GET /api/meals`, feeds an iPhone home screen widget

- **Date:** 2026-12-14
- **Status:** Accepted
- **PRD reference:** New; builds on §4.1, D-006 and D-019

**Context:** The household wants the next planned meal on their iPhone home screen. A PWA can't add home screen widgets on iOS (the manifest's `widgets` member works only on Windows), so the widget is a native one, built in the Claude iPhone app, that fetches its data over HTTPS. A widget sends no cookies, so it can't use the `tz` cookie (D-006). Meals have a date and a meal type but no time, so "next" needs a rule for when a meal is over.

**Decision:** The widget reads `GET /api/meals`, a read-only collection filtered by its query rather than a widget-specific path: `from` (a date, default today in `tz`), `days` (1 to 31, default 7) and `tz` (an IANA zone). An invalid query gets a 400 with the fields at fault. The response has `timeZone`, `from`, `to` and `meals`, by date, then breakfast, lunch, dinner, then the order added. The widget asks for `?days=8&tz=<its zone>`, today and the next seven days, and skips the meals whose `endsAt` has passed. Each meal has `id`, `date`, `mealType`, `mealName`, `notes`, `endsAt` (epoch milliseconds when its slot is over) and `url` (the meal planner's week for that date). A slot is over at 10:30 for breakfast, 14:30 for lunch and 21:00 for dinner, local time (`MEAL_END_TIMES` in `src/lib/meals.ts`), so the meal being eaten now stays "next" until its slot ends. An invalid or missing `tz` falls back to `APP_TIME_ZONE`. The response is `Cache-Control: no-store`. The endpoint has no authentication, like the rest of the app, and reads only. Because every meal has `endsAt`, the API needs no "upcoming" filter: the same check finds the next meal and lets the widget move on between fetches without asking again.

**Consequences:** The widget itself lives outside this repo, as a Claude artifact that calls the production URL, so a change to the response shape must stay backward compatible or the widget must be updated with it. The end times are constants; making them a setting later touches one place. Anyone who knows the URL can read the next week's meal names and notes, which the pages already show to anyone with the URL; adding login to the app would need a token for the widget too.

### D-022: The week in one row, a widened day for the open form, and a delete confirmation

- **Date:** 2026-12-16
- **Status:** Accepted
- **PRD reference:** §4.1; implements `plans/Meal Planner Week-in-One-Row and Expanded Meal Editing.md`; amends D-014

**Context:** The plan asks for the seven days in one row with breakfast, lunch and dinner lined up, a wider day and larger form while editing, a warning before unsaved changes are lost, keyboard support, and a confirmation before deleting. It leaves two questions open (squeeze the other days or open a centered panel; what narrow windows and phones see) and suggests a feature flag.

**Decision:** The Meals page shows Monday to Sunday as one CSS grid row, each day a subgrid spanning the header and three slot rows, so slots line up across days. The page breaks out of the layout's `max-w-5xl` column to at most 80rem. Today has an accent border and a "Today" tag. The open question is answered with the plan's current design: the day holding the open form (edit or add) widens to 2.6 shares (`weekColumns()` in `src/lib/meals.ts`), the other days narrow and dim to 70% but stay visible, and its header shows "Editing lunch" or "Adding lunch". Below the column minimums (8.5rem per day, 7rem when another day is open) the row scrolls sideways; on phones the open day's minimum is the visible width (`min(24rem, 100vw - 3rem)`), so a phone shows the whole form, and the row scrolls to the open day or to today. The form has 48px fields, a meal name text box that grows to fit, and a five-line notes box; Save is primary, Cancel secondary and "Delete meal" sits at the far right. Delete now asks first: "Delete meal" adds `&confirmDelete=1` to the URL, which shows "Delete “name”? This can’t be undone." with a delete button and "Keep meal", so it still works from the URL and without JS. While the form has changes, clicking any link other than Cancel, Delete or Keep, or reloading or closing the tab, asks "You have unsaved changes. Leave without saving?" (`useUnsavedChangesGuard` in `src/components/unsaved-changes.ts`). Escape cancels (asking first if there are changes), Enter in the meal name saves, and in notes Enter adds a line while Ctrl or Cmd + Enter saves, because notes are often several lines. Line breaks pasted into a meal name become spaces. Columns animate their width unless the user prefers reduced motion. There is no feature flag: this is a one-household app with one deploy, so the PR and its recordings are the review step.

**Consequences:** Browser Back while editing isn't guarded (only links, reload and closing are), since Next's client router has no hook to cancel it. The form now lives in a wider column, so the page needs JS for the width animation and scroll but not for saving or deleting. The day headings are now `h3` and slot headings `h4`. E2E tests cover the row, alignment, sideways scrolling, the today tag, the widened day, Cancel, Escape, Enter, the unsaved-changes prompt and the delete confirmation.

### D-023: A warm color theme, set by color ramps and semantic tokens in one file

- **Date:** 2026-12-16
- **Status:** Accepted; its warm palette and terracotta icons are superseded by D-026 (the ramps and semantic tokens stay)
- **PRD reference:** New; amends the icon color in D-019

**Context:** The household wants a cozier look that suits a meal planner, and wants to be able to retune the colors in one place. The app had eight semantic color variables in `globals.css` (green accent, cool grays), but no ramps, and some colors lived outside them: error and delete styling used Tailwind's built-in reds and white, and the installed app's colors (`src/lib/app.ts`), the offline page and the icons repeated hex values by hand.

**Decision:** Colors are set in two layers, both in `src/app/globals.css`. The first is four ramps, each with steps 50 to 950, in a `@theme static` block: `oat` (warm cream to dark brown neutrals), `clay` (terracotta, the accent), `berry` (a red with a pink lean for danger, so it doesn't read as the orange accent) and `honey` (ochre for warnings). The second is the semantic tokens components use (`background`, `surface`, `foreground`, `muted`, `border`, `accent`, `danger`, `warning`), each pointing at a ramp step, separately for light and dark mode. Light mode is cream (`oat-100`) with ivory cards, dark brown text and a terracotta accent (`clay-600`); dark mode is a warm near-black (`oat-950`) with a soft terracotta accent (`clay-300`). The theme sets `--color-*: initial`, so Tailwind's default palette (`red-700`, `white` and so on) is gone, and components use only the semantic tokens; the old reds now use `danger`. The icons are the same plate, fork and knife in ivory (`oat-50`) on terracotta (`clay-600`), re-rendered from `src/app/icon.svg`. `src/lib/app.ts`, `public/offline.html` and `icon.svg` can't read CSS variables, so they keep hex copies, and `src/app/theme.test.ts` fails if those drift from `globals.css`, if a token's text falls below WCAG AA contrast (4.5:1) on the page or a card, or if a component uses a default Tailwind color or a hex value.

**Consequences:** Retuning a shade means editing one ramp value; changing which shade a role uses means editing one semantic line, then updating the copies the test names. Adding a color means adding a ramp step or token, since default palette classes now produce no CSS. Installed apps keep their old home screen icon until the OS refreshes it (on iPhone, re-adding the app); the offline page's cache name went to `offline-v2` so installed apps fetch the new colors.

### D-024: Vercel skips commits that have no `package.json`

- **Date:** 2026-12-16
- **Status:** Accepted
- **PRD reference:** §7 (hosting); extends D-017

**Context:** PR recordings are pushed to orphan branches that hold only media files (`docs/pr-media`, and earlier `docs/pr-media-pwa`, `docs/grocery-lists-ui-recordings`, `media/inventory-pr-recordings`). Vercel builds every pushed branch, so each push made a failed Preview deployment. A `vercel.json` rule (`git.deploymentEnabled` or `ignoreCommand`) on `main` doesn't help, because Vercel reads `vercel.json` from the commit it deploys, and the media branches don't contain it.

**Decision:** Set the Vercel project's Ignored Build Step to `test ! -f package.json`. It exits 0, which tells Vercel to skip the build, when the commit has no `package.json`, and exits 1, which builds as usual, otherwise. It goes by content rather than branch name, so any future media branch is skipped whatever it's called.

**Consequences:** The setting lives in the Vercel dashboard, not the repo, so DEPLOYMENT.md records it. Skipped commits show as "Canceled" with "Ignored Build Step" instead of failing. To deploy a branch without a `package.json` on purpose, clear the setting.

### D-025: A light or dark choice on the Settings page, kept per device

- **Date:** 2026-12-16
- **Status:** Accepted
- **PRD reference:** New; builds on D-023

**Context:** The app followed only the device's light or dark setting (D-023). The household wants to pick light or dark by hand.

**Decision:** The Settings page has an Appearance card with three choices: Match device (the default), Light and Dark. The choice is saved in the browser's `localStorage` (`theme`), so each device or browser keeps its own and nothing is sent to the server; it isn't household data, and keeping it out of cookies keeps the root layout free of per-request reads under Cache Components. Choosing applies at once without a reload. An inline script in the root layout's `<head>` (`THEME_SCRIPT` in `src/lib/theme.ts`) applies a saved choice before the first paint, so pages never flash the other theme. A choice sets `data-theme="light"` or `"dark"` on `<html>`, which sets `color-scheme`; each semantic token in `globals.css` is now `light-dark(light step, dark step)`, so one line per token covers both modes and the device setting and the manual choice use the same values. Tailwind's build (Lightning CSS) turns `light-dark()` into variables that work in every browser the app supports. The `theme-color` tags follow the choice too, so the browser and installed app bars match. Components don't use Tailwind's `dark:` variant, which would follow only the device; `theme.test.ts` rejects it.

**Consequences:** The choice doesn't follow the household from one device to another, and clearing site data resets it to Match device. Without JavaScript the page follows the device. The offline page (`public/offline.html`) still follows the device, since it is static and rarely seen. The layout's `<html>` has `suppressHydrationWarning`, because the script sets `data-theme` before React hydrates.

### D-026: Back to the green palette, on the same color ramps

- **Date:** 2026-12-23
- **Status:** Accepted
- **PRD reference:** New; supersedes D-023's palette, keeps its token structure and D-025

**Context:** After living with the warm cream and terracotta theme (D-023), the household prefers the green look the app had before it.

**Decision:** Restore the earlier colors exactly, but keep D-023's structure: four ramps from 50 to 950 in `globals.css` and the semantic tokens pointing at their steps with `light-dark()` (D-025). The warm ramps are replaced by `ink` (cool neutrals: `ink-50` white cards, `ink-100` page, `ink-900` text and dark cards, `ink-950` dark page), `pine` (green accent: `pine-600` #2f6f4f in light mode, `pine-300` #6fbf8f in dark mode), `poppy` (red danger: `poppy-700` and `poppy-400`) and `mustard` (warnings: `mustard-600` and `mustard-400`). Each step the app used before holds its old hex value, and the other steps fill the ramp around them, so every page looks as it did before D-023 apart from light-mode text, which moves from #1f2328 to `ink-900` (#1f2428), a difference too small to see. The ramp names avoid Tailwind's default color names, which `theme.test.ts` rejects in components. The icons go back to the white plate, fork and knife on #2f6f4f (the files from D-019), the installed app colors and offline page use the restored tokens, and the offline cache is `offline-v3`.

**Consequences:** The light, dark and match-device setting (D-025), the drift and contrast tests and the ban on raw colors all stay. Installed apps keep the terracotta home screen icon until the OS refreshes it (on iPhone, remove and re-add the app).
