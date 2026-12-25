# Creator League E2E (Playwright)

Real-browser end-to-end tests against a fully isolated stack: a dedicated backend
(`:4100`, `creator_league_e2e_test`, its own evidence-storage working directory) and a
dedicated frontend (`:5174`). This suite **never** touches `creator_league_dev` or
`creator_league_test`, and never reuses an already-running dev server — see
`docs/CREATOR_LEAGUE_V1_E2E_TESTING_ARCHITECTURE_AUDIT.md` for the full architecture
rationale and `docs/CREATOR_LEAGUE_V1_E2E_TESTING_ARCHITECTURE_AUDIT.md`'s dated
"E2E Task 2 implementation" section for what's actually built vs. still proposed.

**E2E Task 3 added comprehensive cross-portal business-workflow, tenant-isolation,
file-security, negative-case, and responsive coverage** on top of Task 2's 27 smoke
tests — 113 tests total, 113/113 passing. See
`docs/CREATOR_LEAGUE_V1_E2E_TEST_COVERAGE_REPORT.md` for the full, living coverage
record (test IDs, what's verified, what's explicitly not covered yet) and
`docs/CREATOR_LEAGUE_V1_E2E_TESTING_ARCHITECTURE_AUDIT.md`'s dated implementation
sections for how the infrastructure itself was built.

## Suite layout (after E2E Task 3)

```text
e2e/tests/
  public/       Task 2 — public-site smoke (8 tests)
  auth/         Task 2 — unauthenticated access + login smoke (5 tests)
  portals/      Task 2 — per-role login + dashboard + cross-role smoke (14 tests)
  workflows/    Task 3 — the 7 cross-portal business journeys (XPT-001..007),
                driven via e2e/helpers/api.ts's real-HTTP, CSRF-aware request
                helpers, plus ui-verification.spec.ts which re-checks a few of
                those same state changes through an actual browser page
  isolation/    Task 3 — Brand A/B and Creator A/B tenant isolation, via direct
                API requests (not hidden-nav-item inference)
  security/     Task 3 — payment-evidence file-upload validation/ownership,
                plus a focused negative/business-rule suite (CSRF, invalid
                state transitions, duplicate operations, invalid inputs)
  responsive/   Task 3 — Chromium viewport emulation at 375×812, 390×844,
                768×1024, 1280×800 for a representative set of pages
```

`e2e/helpers/api.ts` is the one place that knows how to drive the real backend
(campaign creation/review/activation, applications, submissions, billing, creator
payments, public inquiries) via authenticated `APIRequestContext` calls with the
real CSRF cookie/header dance — every workflow/isolation/security test imports from
here rather than re-deriving routes/payloads per file. `e2e/helpers/files.ts`
generates tiny, synthetic, correctly-signed JPEG/PNG/PDF buffers at test-run time
(never committed, never a real document) for the file-upload tests.

## Running a subset

```bash
npx playwright test e2e/tests/workflows/          # just the cross-portal journeys
npx playwright test e2e/tests/isolation/          # just tenant isolation
npx playwright test e2e/tests/security/           # file-upload + negative cases
npx playwright test e2e/tests/responsive/          # viewport checks
npx playwright test e2e/tests/public/ e2e/tests/auth/ e2e/tests/portals/  # original Task 2 smoke only
npx playwright test -g "XPT-003"                  # by test-name substring
```

## Inspecting failures

- `npm run test:e2e:report` opens the last HTML report — click a failed test for
  its screenshot, trace, and video (trace only on first retry/failure, per config).
- `npx playwright show-trace test-results/<test-folder>/trace.zip` opens a single
  trace directly (step-by-step DOM snapshots + network calls).
- Most Task 3 failures during development were caused by one of two things, worth
  checking first: (1) a response-shape mismatch — this backend's **paginated admin
  list endpoints** (`/applications/list`, `/submissions/list`,
  `/campaign-inquiries`, `/admin/campaigns`, `/admin/billing`, `/admin/payments`)
  all return `{ items, page, pageSize, total, totalPages }`, **not** a
  semantically-named key like `applications`/`submissions` — only the
  creator-facing `"mine"` routes and single-record detail routes use semantic keys;
  (2) a date-format mismatch — `claimedTransactionDate` on the payment-evidence
  submission endpoint requires plain `YYYY-MM-DD`, not a full ISO datetime string.

## Required local software

- Node.js (this repo is tested on v26.13.1; the installed `@playwright/test` requires
  Node `>=20`).
- PostgreSQL running locally (the same instance `backend/.env`/`.env.test` already
  use — confirm with `psql --version`; on this machine it lives at
  `C:\Program Files\PostgreSQL\16\bin\psql.exe`, not on `PATH` by default).
- Everything else (`@playwright/test`, Chromium) is already installed as part of this
  task — see "Playwright installation" below only if you need to redo it elsewhere.

## Playwright installation / browser

`@playwright/test` is already a root `devDependency` (`^1.66.1`). If setting this up
on a fresh machine:

```bash
npm install -D @playwright/test   # only if not already in package.json
npx playwright install chromium   # Chromium only — this project doesn't use Firefox/WebKit
```

**Do not assume a machine-wide cached Chromium build is usable.** Playwright pins an
exact browser revision per version; a stale cache (e.g. an old `chromium-1255` from
some unrelated prior install) will fail with `Executable doesn't exist...`. Running
`npx playwright install chromium` is safe to re-run — it only downloads what's
actually missing for the installed `@playwright/test` version, and removes an
unused stale revision it finds.

To verify a real launch works (useful after any Playwright version bump):

```bash
node -e "require('playwright-core').chromium.launch({headless:true}).then(b=>b.close()).then(()=>console.log('OK'))"
```

## E2E environment configuration

Two env files, both git-ignored, neither created automatically — see "Database
creation prerequisites" below for how to (re)generate them:

- `backend/.env.e2e` — backend config: `NODE_ENV=test`, `PORT=4100`,
  `DATABASE_URL` pointed at `creator_league_e2e_test`, dedicated `SESSION_SECRET`/
  `CSRF_SECRET` (never reused from `.env`/`.env.test`), `FRONTEND_ORIGIN=http://localhost:5174`,
  an `E2E_MARKER` the safety guards check for, and `E2E_*_PASSWORD` vars for the five
  seeded role accounts (Admin, Brand A/B, Creator A/B). `GOOGLE_CLIENT_ID`/
  `YOUTUBE_API_KEY` are deliberately left unset — those integrations are out of scope
  for E2E (see "External services" below).
- `.env.e2e` (repo root) — frontend config: just `VITE_API_URL=http://localhost:4100`.
  Loaded via Vite's mode-specific env file mechanism (`vite --mode e2e`), which takes
  precedence over `.env.local`/`.env` — no risk of accidentally picking up the normal
  dev backend URL.

Nothing prints these files' values anywhere (console, logs, reports) — if you need to
confirm a variable is *set* without seeing its value, use `grep -oE '^[A-Za-z0-9_]+='
backend/.env.e2e` (names only).

## Database creation prerequisites

Before `backend/.env.e2e` can point at a real database, `creator_league_e2e_test` must
exist and be migrated. This is a one-time step per machine (idempotent to re-run):

1. Confirm PostgreSQL is reachable and the existing dev DB user has `CREATEDB`:
   connect with whatever `DATABASE_URL` is already in `backend/.env` and run
   `SELECT rolcreatedb FROM pg_roles WHERE rolname = current_user;` — if this comes
   back `false`, **stop** — do not escalate privileges, use a different user, or fall
   back to an existing database.
2. Confirm `creator_league_e2e_test` doesn't already exist in a state you don't
   recognize: `SELECT datname FROM pg_database WHERE datname = 'creator_league_e2e_test';`
   — if it already exists and you don't know why, inspect it (`SELECT tablename FROM
   pg_tables WHERE schemaname='public'`) before doing anything else with it.
3. Create it: connect to the neutral `postgres` admin database (not `creator_league_dev`
   directly) and run `CREATE DATABASE "creator_league_e2e_test";`.
4. Write `backend/.env.e2e` with `DATABASE_URL` pointed at that new database only —
   never copy `creator_league_dev`'s or `creator_league_test`'s URL verbatim.
5. Apply migrations — **`prisma migrate deploy` only, never `migrate dev` or
   `migrate reset`**:
   ```bash
   cd backend
   npx dotenv -e .env.e2e -- npx prisma migrate deploy
   ```
6. Verify: `npx dotenv -e .env.e2e -- npx prisma migrate status` should report
   "Database schema is up to date!" with all 12 migrations applied.
7. Sanity-check isolation immediately after: re-run `prisma migrate status` against
   `.env` and `.env.test` and confirm their output is *unchanged* from before you
   touched anything.

The database-safety guard (`backend/e2e-setup/db-guard.ts`, re-checked independently
by `e2e/helpers/database-safety.ts` on the Playwright side) refuses to seed or clean
up data unless `DATABASE_URL` contains `creator_league_e2e_test`, `NODE_ENV=test`, and
the `E2E_MARKER` env var is set — both checks fail closed.

## Evidence storage isolation

Payment-evidence files are stored at a path hardcoded relative to the backend
process's working directory (`backend/src/utils/file-storage.ts`), not an env
variable. To keep this isolated from `backend/storage/payment-evidence` (used by the
normal dev/test backend) **without touching application code**, the E2E backend is
always launched from `backend/.e2e-runtime/` (see `playwright.config.ts`'s `webServer`
entry — `cwd` + a relative `../src/server.ts` / `../.env.e2e`), so its evidence
directory resolves to `backend/.e2e-runtime/storage/payment-evidence` instead. That
directory is created automatically on first upload (`mkdir(..., {recursive:true})`) —
nothing to provision manually. It's git-ignored as a whole
(`backend/.e2e-runtime/` in `backend/.gitignore`). Cleanup, when needed, is simply
deleting that one directory — never anything under `backend/storage/`.

## How role accounts are prepared

Five fixed, clearly-marked identities (`admin@creatorleague-e2e.test`,
`brand-a@`/`brand-b@`, `creator-a@`/`creator-b@`, same domain) are created idempotently
by `backend/e2e-setup/seed-identities.ts`, run automatically by Playwright's
`globalSetup` (`e2e/setup/global-setup.ts`) before any test. Each goes through the
real application code path:

- **Admin**: no HTTP path creates Admins by design — a direct, guarded Prisma insert
  (mirrors `backend/tests/helpers.ts`'s existing `createAdminDirectly()` precedent).
- **Brand A / Brand B**: a real invitation (`createBrandInvitation`) followed by a
  real acceptance (`acceptBrandInvitation`) — the actual service functions, not a raw
  row insert.
- **Creator A / Creator B**: the real `registerCreator` service function.

Passwords live only in `backend/.env.e2e` (`E2E_*_PASSWORD`), never hardcoded in test
source. `global-setup.ts` then performs a **real login** per role via
`POST /api/auth/login` (CSRF dance included, same as the real frontend) and saves each
session as a separate `storageState` file under `e2e/.auth/` — `admin.json`,
`brandA.json`, `brandB.json`, `creatorA.json`, `creatorB.json`. Tests consume these
through `e2e/fixtures/auth.fixture.ts`'s role-scoped fixtures (`adminPage`,
`brandAPage`, etc.), each a fresh `browser.newContext()` — contexts never share
cookies, so one role's session can never leak into another's test.

If a `storageState` file is ever stale/invalid (e.g. the seeded account's password
changed), just delete `e2e/.auth/` and re-run — `global-setup.ts` regenerates
everything from scratch every run; nothing is assumed to still be valid from a
previous run.

## Running the suite

```bash
npm run test:e2e           # headless, full suite
npm run test:e2e:headed    # headed (visible browser)
npm run test:e2e:ui        # Playwright's interactive UI mode
npm run test:e2e:report    # open the last HTML report
```

Playwright's `webServer` config starts both the E2E backend and frontend
automatically, waits for `/api/health` and the frontend root to respond, runs
`globalSetup`, runs the tests, then **stops both servers it started** — it never
touches whatever is already running on the normal dev ports (`:4000`/`:5173`).
`reuseExistingServer` is deliberately `false` everywhere, so this can never
accidentally attach to an already-running dev server pointed at the wrong database.

To stop the E2E stack manually mid-run, `Ctrl+C` the Playwright process — it tears
down its own spawned `webServer` processes on exit.

## What cleanup does and does not do

There is currently no automated per-test cleanup — this first batch of tests is
read-mostly (auth, navigation, route protection) and doesn't accumulate meaningful
state beyond the 5 seeded identities (re-running `seed-identities.ts` is a no-op if
they already exist). The one write path exercised (`required-field validation` /
form-filling tests) never actually submits a valid campaign inquiry, so no
`CampaignInquiry` rows are created by this batch.

**Deliberately not implemented**: a generic "wipe everything" cleanup helper. Any
future cleanup must (1) pass the same database-safety guard, and (2) delete only
records it can prove it created (e.g. by a tagged identifier), never a table-wide
`deleteMany()` — that pattern is reserved for `backend/tests/setup.ts`'s own, separate
test-database reset, not for the E2E database.

## Troubleshooting

- **`Executable doesn't exist at ...chromium...`**: the installed `@playwright/test`
  version expects a different Chromium revision than what's cached. Run
  `npx playwright install chromium`.
- **`spawnSync npx.cmd EINVAL` / similar on Windows**: a child-process spawn needs
  `shell: true` (or `cmd.exe` explicitly) to run `.cmd` shims — see
  `e2e/setup/global-setup.ts`'s `execSync` call for the working pattern.
- **Login steps time out / `strict mode violation` on a locator**: check for case-
  insensitive label/role-name collisions first (e.g. `getByLabel("Password")` also
  matches a "Show password" toggle button; `getByRole("link", {name: "Start a
  Campaign"})` also matches the footer's lowercase "Start a campaign" link) — scope
  by a stable container (`page.locator("header")...`) rather than relaxing the
  assertion.
- **A role's `storageState` seems wrong / session stuck on a previous run's data**:
  delete `e2e/.auth/` entirely and re-run; it's always regenerated.
- **Vitest tries to run Playwright spec files (`test.describe() did not expect...`)**:
  confirm `vitest.config.ts`'s `exclude` still includes `e2e/**` — the two test
  runners' default file-discovery globs both match `*.spec.ts`.
- **ESLint flags `react-hooks/rules-of-hooks` inside `e2e/fixtures/`**: Playwright's
  fixture-teardown parameter is conventionally named `use`, which
  `eslint-plugin-react-hooks` pattern-matches as if it were a React Hook — see the
  `e2e/**/*.{ts,tsx}` override block in `eslint.config.js`.
