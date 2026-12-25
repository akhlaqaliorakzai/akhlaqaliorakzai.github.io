# Creator League V1 — End-to-End Testing Architecture Audit (E2E Task 1)

**Status:** Read-only feasibility and architecture audit. No E2E framework, database, or test files were created. Awaiting review before any implementation begins.

**Git baseline (recorded before any inspection):** HEAD `7961a488dfd3bd7bf647c5e9315ffa19c5a544c1`, working tree at 339 total changed paths (167 untracked / 30 deleted / 142 modified) — see §14 for final reconciliation.

Findings below were gathered via five parallel, independent, read-only investigation passes over the actual repository (not from memory or documentation alone). Every finding is labeled **Confirmed** (verified directly against source/environment), **Recommendation** (a proposal, not yet built), **Assumption** (reasoned but not directly tested), or **Unverified** (could not be checked safely or within scope).

---

## 0. Reconciliation — 2026-12-25 (E2E Task 1.1)

A follow-up read-only reconciliation pass re-verified the claims below against current source rather than trusting the original audit's wording. **No application code, dependencies, databases, or Playwright artifacts were touched in this pass** — the only file modification is this document. Git HEAD was unchanged across the reconciliation (`7961a488dfd3bd7bf647c5e9315ffa19c5a544c1`); working-tree counts moved from 340 to 341 total paths, the sole delta being this file's edit.

**1. PUB-001 / the "Task-49 Brands section" reference — re-verified, confirmed accurate.** Read `src/pages/home-page.tsx` directly: `BrandsSection` is imported and rendered as a real, live section between `ProjectsSection` and `CreatorsSection` (not a proposal, not dead code). It is wired into `HOME_SECTIONS`/`HOME_SECTION_ORDER` (`src/constants/sections.ts`) and into `NAV_ITEMS` (`src/constants/navigation.ts`), and its presence is covered by passing tests in `home-page.test.tsx`. It exists only in the uncommitted working tree (nothing in this repository is committed beyond HEAD `7961a48...`, including nearly every other application file — nothing about that is specific to this section). PUB-001's description is correct as written; no change was needed to that row.

**2. Test counts — corrected.** The original audit's figure of "234 Supertest tests" (§1, §9, §14) was carried over uncritically from `CLAUDE.md`'s Phase-6-era "Known limitations" section and is **stale**, not current. Direct evidence:
   - `docs/CREATOR_PORTAL_AUDIT.md:806-814` already documents this independently: CLAUDE.md's "234 tests" and "17 tests" figures are explicitly called "stale relative to the current repository state," and that same note flags CLAUDE.md's "no notification system... exist yet" claim as **incorrect** — a real in-app `Notification` system exists today with its own passing suite (`backend/tests/notifications.test.ts`), confirmed present in the current `backend/tests/` listing (item 3 below).
   - `docs/CREATOR_LEAGUE_V1_END_TO_END_READINESS_AUDIT.md:197,201` records an **actual prior execution** (not re-run in this task): backend "28 files, 481 tests, clean on first run"; frontend "87 files, 1109 tests, clean on first run."
   - **Frontend, verified by actual execution this session** (run earlier in this conversation, after the Task-49 homepage changes, not re-run for this reconciliation since nothing in `src/` has changed since): `npx vitest run` → **87 test files, 1115 tests, all passing**. The file count (87) matches the prior audit's figure exactly; the case count (1115 vs. the prior 1109) is a +6 delta consistent with the handful of new assertions added in Task 49 (navbar/mobile-nav/home-page test updates) — not a discrepancy, a timeline difference.
   - **Backend, NOT executed in this task** (executing the suite truncates `creator_league_test` via `backend/tests/setup.ts`'s `beforeAll`/`afterEach` reset — forbidden under this task's rule #3, even though it only ever targets the dedicated test database). Instead, a static, read-only count was taken: `grep -rE "^\s*(it|test)\(" backend/tests/*.test.ts` → **476** call sites across the current **28** test files (`find backend/tests -name "*.test.ts" | wc -l` → 28, matching the prior audit's file count exactly — no backend test files have been added or removed since that prior execution). 476 (static call-site count) vs. 481 (previously executed, not re-confirmed here) is a small, explainable gap (one `it.each(...)` call site was found, which expands into multiple runtime tests — accounting for part or all of the difference).
   - **Corrected figures to use going forward**: frontend — **1115 tests / 87 files, verified by actual execution this session**. Backend — **approximately 476-481 tests / 28 files**; the file count is independently confirmed current, the test-case count is a documented prior execution result corroborated by, but not re-confirmed via, today's static analysis. **234 should be treated as obsolete and not cited again** without a note that it predates at least 13 of the 28 current backend test files (billing-evidence, billing-invoices, billing-payments, campaign-inquiries, campaign-inquiries-rate-limit, campaigns-brand-review, campaigns-isolation, notifications, auth-password-change, remember-me, require-permission, youtube-sync, admin-brands-directory, admin-creators-directory — none of which exist at the Phase-6 snapshot that "234" came from).
   - Inline corrections were applied at the three places this document cited "234" (§1 Executive summary, §9 Security, §14 Phase 5 roadmap row) — each now points back to this section instead of restating the stale number.

**3. Creator re-application after rejection/withdrawal — new finding, corrects an inventory gap.** Read `backend/src/modules/campaigns/applications.service.ts:1-43` and `backend/prisma/schema.prisma:715` directly: `CampaignApplication` has a **status-independent** `@@unique([campaignId, creatorProfileId])` constraint, and `applyToCampaign()` catches the resulting Prisma `P2002` violation to produce "You have already applied to this campaign." There is no re-apply, re-open, or "replace existing application" code path anywhere in this file. **Confirmed: once a creator has any application row for a campaign — PENDING, ACCEPTED, REJECTED, or WITHDRAWN — they can never apply to that campaign again, by any route.** This was implicit but not explicit in the original CRE-011/CRE-014 rows; both are corrected below (§7B) to state this plainly rather than leaving it inferable.

**4. Admin confirmation dialogs — confirmed as a real, reusable pattern.** `grep` for `ConfirmDialog` usage found it wired into 7 real consequential-action components: `account-status-toggle.tsx` (creator/brand activation), `admin-brands-page.tsx`, `admin-participants-panel.tsx`, `campaign-lifecycle-controls.tsx`, `admin-referrals-panel.tsx`, `admin-billing-detail-page.tsx`, and `wallet-card.tsx`. This is **Verified** as an existing UI pattern, not proposed. Not every single consequential admin action (e.g., the specific reject-payment-submission or revoke-invitation buttons) was individually traced to confirm each one uses this exact component — that finer-grained mapping remains **Unverified** and should be a quick check during Phase 3 test-writing, not assumed from this pattern's general prevalence.

**5. `NODE_ENV`/E2E environment support — re-verified directly, unchanged conclusion.** Read `backend/src/config/env.ts:4` directly: the zod enum is exactly `["development", "test", "production"]`, with no `"e2e"` value — confirming the original audit's §5/§6 claim. Adding one would be a genuine one-line code change (plus whatever downstream code keys off `isTest`/`isProduction`); the no-code-change alternative (reuse `NODE_ENV=test` with a distinct `.env.e2e` pointed at `creator_league_e2e`) remains the recommended default, per the original audit. Not changed in this task.

**6. Evidence storage path — re-verified directly, one new detail added.** Read `backend/src/utils/file-storage.ts:18,28-30` directly: `STORAGE_ROOT` is still exactly `path.resolve(process.cwd(), "storage", "payment-evidence")`, confirmed hardcoded. **New detail**: `ensureStorageRoot()` calls `mkdir(STORAGE_ROOT, { recursive: true })` on every save — the directory is **created automatically on first upload**, not a manual prerequisite. This slightly simplifies Phase 1 planning: an isolated E2E evidence directory needs no manual provisioning step, only a distinct working directory (or a future env-configurable root) for the backend process to resolve `process.cwd()` against. No cleanup-on-test-completion mechanism exists today (confirmed — nothing in `file-storage.ts` deletes files); a Phase 1 cleanup utility would need to delete the isolated directory wholesale between E2E runs.

**7. `.gitignore` coverage for future Playwright artifacts — checked directly, gap found.** Root `.gitignore` (full contents read) has **no** existing rule for `playwright-report/`, `test-results/`, or any proposed `e2e/.auth/`-style storageState directory. `backend/.gitignore` separately covers `storage/` (evidence files) and `.env`/`.env.test`, but nothing frontend-side anticipates Playwright's own output. **This is a real, concrete Phase 1 prerequisite** (§7, updated): new `.gitignore` entries must be added — not performed in this task, since it would be a repository file change outside this task's sole authorized edit.

No other claim in the original audit was found to be inaccurate on re-verification; the database-isolation (§5), auth/session/CSRF (§6), security (§9), and external-service (§11) sections were spot-checked against the same source files cited originally and matched exactly.

---

## 0.1 — E2E Task 2 implementation (2026-12-25)

**This section records what was actually built and verified by running it — not a plan.** It implements Phase 1 (infrastructure) and Phase 2 (auth + per-portal smoke) of the roadmap in §14, plus a thin slice of Phase 3 (basic cross-role checks). **Phases 3's full functional journeys, Phase 4 (cross-portal business workflows), and Phase 5 (security/negative/edge-case depth) are explicitly NOT implemented here** — this batch deliberately stops at smoke-level coverage, per its own task brief ("Do not proceed to the full cross-portal business workflow suite in this task").

**Playwright & browser — verified by actual execution, not just inspection.** `@playwright/test@1.66.1` installed as a root devDependency. The previously-unverified browser-launch gap (§3/§16) is now closed: the cached Chromium (revision 1255) turned out to be **incompatible** with 1.66.1 (which expects revision 1260) — confirmed by a real failed launch attempt, then fixed via `npx playwright install chromium` (Chromium only, no other engine), then **re-verified with a real `chromium.launch({headless:true})` that successfully rendered a page** — the first actual, executed confirmation in this project's history, not an inference from a cache directory existing.

**Dedicated E2E database — created and migrated, not just planned.** `creator_league_e2e_test` (note the `_test` suffix per this task's explicit naming requirement, so the existing backend test suite's own `DATABASE_URL.includes("test")` guard would still correctly refuse to run against it if ever misconfigured) was created via a connection scoped to the neutral `postgres` admin database (never `creator_league_dev` directly), then migrated cleanly with `prisma migrate deploy` — all 12 migrations applied with zero errors on the first attempt, consistent with §5's reasoning that fresh databases don't inherit the dev database's drift. Verified via `prisma migrate status` immediately after (both the E2E and, separately, the dev/test databases — confirming dev/test were completely unaffected: dev still shows the same one pending migration it always has, test still reports "up to date"). A dedicated `backend/.env.e2e` (git-ignored, added to `backend/.gitignore` explicitly since the existing `.env.test`/`.env.*.local` patterns didn't cover this filename) holds its own freshly-generated `SESSION_SECRET`/`CSRF_SECRET` and per-role account passwords — never copied from `.env`/`.env.test`.

**Evidence storage isolation — resolved without an application-code change.** The E2E backend is launched from a dedicated working directory, `backend/.e2e-runtime/` (git-ignored), so the existing hardcoded `process.cwd()`-relative storage path resolves to `backend/.e2e-runtime/storage/payment-evidence` — physically separate from `backend/storage/payment-evidence` used by dev/test, achieved purely through `playwright.config.ts`'s `webServer.cwd`, with zero changes to `backend/src/utils/file-storage.ts`. No evidence files were created in this batch (no smoke test triggers a real upload).

**Five role identities — seeded through real application code, not raw inserts (except where no HTTP path exists for one).** `backend/e2e-setup/seed-identities.ts` (idempotent, guarded by `backend/e2e-setup/db-guard.ts` which fails closed unless `NODE_ENV=test`, `DATABASE_URL` contains `creator_league_e2e_test`, and an `E2E_MARKER` env var is present) creates: Admin via a direct Prisma insert (no HTTP path creates Admins, by design — mirrors `backend/tests/helpers.ts`'s existing `createAdminDirectly()` precedent); Brand A and Brand B via the real `createBrandInvitation` + `acceptBrandInvitation` service functions (a real invitation → real acceptance, not a raw row); Creator A and Creator B via the real `registerCreator` service function. All five then get a **real browser-equivalent login** (`POST /api/auth/login`, including the real CSRF cookie/header dance) performed by Playwright's `globalSetup`, with each session's cookies saved as a separate `storageState` file under `e2e/.auth/` (git-ignored). `e2e/fixtures/auth.fixture.ts` exposes these as role-scoped Playwright fixtures (`adminPage`, `brandAPage`, `brandBPage`, `creatorAPage`, `creatorBPage`), each backed by its own fresh `browser.newContext()` — contexts don't share cookies, so cross-role session leakage is structurally prevented, not just avoided by convention.

**Two independent, fail-closed safety guards, not one.** `backend/e2e-setup/db-guard.ts` runs inside the backend/seed process itself; `e2e/helpers/database-safety.ts` runs independently on the Playwright side before `globalSetup` does anything. Both must pass. Neither trusts the other.

**27 real browser tests, executed three times, 27/27 passing every time** — public website (homepage, nav including the Task-49 Brands section, Start Campaign form + validation, tracking page, 404, unauthenticated route access), and per-portal smoke (real login through the actual form, reaching the correct portal root, basic same-role dashboard load) for Creator, Brand, and Admin, plus a same-session direct-API check (not just a UI redirect) confirming the backend independently rejects a Creator/Brand session calling an Admin-only endpoint, and accepts an Admin session calling it. Full list and exact counts in §K below.

**Real bugs found and fixed during this implementation (not hidden, not worked around with weaker assertions):**
- Chromium revision mismatch (above) — fixed by reinstalling the correct revision, not by pinning to the stale cache.
- `__dirname` doesn't exist under this repo's `"type": "module"` — fixed with `import.meta.url` + `fileURLToPath`, not by changing the module type.
- `execFileSync("npx.cmd", ...)` fails with `EINVAL` on Windows without a shell — fixed with `execSync(..., {shell: "cmd.exe"})`.
- Running the seed command's `npx dotenv` from the repo root (rather than `backend/`) would have resolved a *different*, incompatible `dotenv` CLI package (no local `dotenv-cli` devDependency at root) — fixed by running it with `cwd: backend/`, where the project's own pinned `dotenv-cli@8.0.0` resolves correctly.
- Several Playwright locators were initially ambiguous due to Playwright's default case-insensitive, substring accessible-name matching (`getByLabel("Password")` also matched a "Show password" toggle button; `getByLabel("Name")` also matched "Company or project **name**"; `getByRole("link", {name:"Start a Campaign"})` also matched the footer's lowercase "Start a campaign" link) and one was simply wrong (`getByRole("button", {name:/submit/i})` — the real button says "Send request") — all fixed by using `exact: true` and/or scoping to a stable container (`page.locator("header")`), never by weakening the assertion itself.
- `page.request.get("/api/admin/creators")` with a relative path resolves against the **frontend's** `baseURL` (`:5174`), not the backend — Vite's SPA fallback served a misleading `200` instead of the real backend's `401`/`403`. Fixed by using the full `E2E_API_URL` absolute URL. This was the kind of false-positive the task's own Part I warned about directly ("A hidden navigation item is not sufficient proof of authorization") — caught and fixed, not left in.
- Vitest's default test-file glob also matches `*.spec.ts`, so it was attempting to execute the new Playwright spec files as Vitest tests (`Playwright Test did not expect test.describe() to be called here`), which in turn destabilized a handful of unrelated frontend test files in the same run. Fixed by adding `e2e/**` to `vitest.config.ts`'s existing `exclude` list (which already excluded `backend/**` for the equivalent reason). Re-confirmed clean afterward: 87/87 frontend test files, 1115/1115 tests — identical to the pre-existing baseline.
- `eslint-plugin-react-hooks` flagged Playwright's fixture-teardown `use` parameter as if it were a React Hook (any function named `use` triggers the rule). Fixed with a scoped `e2e/**/*.{ts,tsx}` override in `eslint.config.js` disabling `react-hooks`/`react-refresh` there specifically — not repo-wide.

**Deliberately not done in this batch** (left for the next, separate task per its own explicit instruction not to proceed into it here): tenant-isolation tests using Brand B/Creator B beyond having their identities provisioned and ready; any test that submits a real campaign inquiry, application, submission, or invoice; file-upload tests; a mobile-viewport project; CI integration. Brand B and Creator B's identities exist and are seeded/logged-in-ready specifically so that future batch doesn't need to revisit this task's setup work.

---

## 0.2 — E2E Task 3 implementation (2026-12-25)

**This builds directly on §0.1's infrastructure** — no database, storage, port, or auth-fixture changes were needed; everything Task 2 built was reused as-is. This section records what Task 3 actually added and verified by running it: 86 new tests (113 total with the original 27), **113/113 passing across 4 consecutive full-suite runs**. Full test-by-test detail lives in `docs/CREATOR_LEAGUE_V1_E2E_TEST_COVERAGE_REPORT.md` — this section covers the architecture/infrastructure additions and the real bugs found while building them, matching this section's own established format.

**New architecture layer: `e2e/helpers/api.ts`.** All 7 cross-portal workflows, both isolation suites, and the negative/security suites are driven through one shared set of authenticated-`APIRequestContext` helpers (real HTTP, real CSRF cookie/header exchange — never a direct Prisma write for anything a real user's action could produce). This is the "API-assisted setup" pattern §12 of this document already recommended, now actually built. A separate `e2e/tests/workflows/ui-verification.spec.ts` layers real browser checks on top of 3 of these API-driven state changes specifically to avoid the failure mode this task's own brief warned about: treating an API 200 as proof a human would ever see the result.

**Confirmed, real defect/policy-gap finding, not fixed:** campaign activation (`POST /api/admin/campaigns/:id/status`) does not check `reviewStatus` at all — a brand-authored campaign can be activated and made live without its review ever being approved. Confirmed directly by reading `campaigns.service.ts:102-127` and `campaign-lifecycle.ts`, then proven by an actual executed regression test (not just source inspection) in `workflows/xpt-003-campaign-review-activation.spec.ts`. Left as-is and documented, per this task's explicit instruction that campaign review/activation policy is not something to change without approval. Full detail in the coverage report §4.

**Real bugs found and fixed while building the test suite itself** (none required weakening an assertion or touching application code):
- Every admin-facing **paginated list** endpoint (`/applications/list`, `/submissions/list` for both admin and brand, `/campaign-inquiries`, `/admin/campaigns`, `/admin/billing`, `/admin/billing/submissions`, `/admin/payments`) returns `{ items, page, pageSize, total, totalPages }` — a generic shape, not a semantically-named key. Several early test assertions assumed `applications`/`submissions`/`inquiries`/`campaigns` as the key (reasonable from the route names, wrong in practice) and were corrected to `items` once the actual service-layer `return` statements were read directly. The **creator-facing `"mine"` routes and single-record detail routes** (`/applications/mine`, `/participations/mine`, `/submissions/mine`, `GET /brands/billing/:id`) correctly use semantic keys — this distinction is now documented in `e2e/README.md` so it isn't rediscovered the hard way again.
- `submitPaymentProofSchema`'s `claimedTransactionDate` requires plain `YYYY-MM-DD`, not a full ISO datetime string — discovered by capturing and reading the actual 400 response body rather than guessing, then fixed once in the shared helper.
- `getMissingFieldsForReview()` (the gate behind `submitCampaignForReview`) requires `description` (≥10 chars), `objective` (≥5 chars), at least one `targetPlatform`, and at least one deliverable before a draft can be submitted for review — a title-only draft (sufficient to *create* a campaign) is not sufficient to *submit* one. The shared `brandCreateDraftCampaign()` helper was updated to include these by default, with a comment explaining why, rather than adding undocumented magic fields to only the specific test that first hit this.
- Vitest's test-file discovery already excludes `e2e/**` (fixed in Task 2); no further Vitest/ESLint config changes were needed for Task 3's new files, confirming that fix was complete.

**Verification performed, not merely claimed:**
- Full combined suite run 4 times (113/113 each time) — confirms determinism, not a single lucky pass.
- Original 27 Task 2 smoke tests re-run **in isolation** (not just as part of the 113) — still 27/27.
- Existing frontend suite (`npx vitest run`): 87/87 files, 1115/1115 tests — identical to the pre-Task-3 baseline.
- `npm run typecheck`: clean. `npm run lint`: 0 errors, same 3 pre-existing warnings as before this task (3 new warnings introduced during development were traced to genuinely-unused imports/variables and removed, re-verified clean afterward).
- `npm run build`: unaffected (Task 3 touched no `src/` application files).
- Dev (`creator_league_dev`) and existing-test (`creator_league_test`) databases' migration status independently re-checked before and after this task's entire test-writing/running cycle — byte-for-byte identical both times (dev: same one pending migration; test: still up to date). **The existing backend Supertest suite was never run in this task**, per its explicit prohibition.
- Evidence files created by this task's file-upload tests (19 files across 3 full runs) were confirmed to land exclusively under `backend/.e2e-runtime/storage/payment-evidence/` — the pre-existing `backend/storage/payment-evidence/` directory (real dev-environment content from earlier, unrelated manual QA) was read-only inspected, never written to.

**Deliberately not done in this batch**, named explicitly rather than silently skipped: invitation-reuse/expiry as a *standalone* negative test (the real flow is exercised as setup infrastructure every run, but no dedicated "reuse a consumed token" test was written); responsive checks beyond 4 representative pages (homepage, Start Campaign, login, Creator dashboard) — Brand/Admin dashboards, campaign detail, submission review, and the payment-evidence form were not checked at every viewport; admin confirmation-dialog *UI* interactions (all Task 3 state transitions go through the API layer, which doesn't exercise confirm dialogs at all); concurrency/race-condition testing of participant limits; audit-log and notification *content* assertions at the E2E layer; social-metrics and referral/wallet workflows as dedicated E2E journeys. None of these are claimed as covered — see the coverage report §9 for the complete, explicit list.

---

## 1. Executive summary

Creator League V1 has **no Playwright, no E2E tests, and no browser-automation tooling installed anywhere in the repository** — confirmed by inspecting both package.json files and both lockfiles. It does have a mature, real backend (29 Prisma models, 12 hand-authored migrations, ~476-481 Supertest API tests across 28 files — corrected from this document's original "234" figure, see §0) and a real frontend (1115 Vitest/RTL tests, verified by actual execution — see §0) across four portals: Public Website, Creator Portal, Brand Portal, and Admin Portal. Every workflow the task brief asked about — including Brand self-serve campaign drafting, which the brief's own wording hinted might not exist — turned out to be real, server-enforced functionality, confirmed by reading the actual route/service code, not assumed from documentation.

The environment is feasible for Playwright: Node v26.13.1, npm 11.20.0, 32GB RAM, ~90GB free disk, and — notably — a Playwright Chromium browser binary is **already cached on disk** (`C:\Users\HP\AppData\Local\ms-playwright\chromium-1255`, `INSTALLATION_COMPLETE` marker present) from some earlier, unrelated use of Playwright on this machine. It is not wired to this repo (no `playwright` package in any `node_modules` here), so a real `chromium.launch()` was **not** verified in this audit — that remains the single most important "verify before trusting" item for Phase 1.

No Playwright MCP server is reachable from this session or discoverable in standard config locations. Playwright Test does not depend on MCP in any way and can be built as a fully standalone suite; MCP is assessed in §13 as a useful *exploratory* aid, never a prerequisite for the automated suite (matching the task's own framing).

A third, disposable `creator_league_e2e` database is assessed as safe to create and initialize cleanly via `prisma migrate deploy` — the documented dev-database drift (re-verified live in this audit, not just read from docs) does not affect a brand-new database, since drift is a property of an already-mutated migration history, not the SQL files themselves.

Two architecture-relevant risks were found that don't block Phase 1 but should be designed around from the start: (1) the payment-evidence storage path is **hardcoded** to `process.cwd()`, not env-configurable — an E2E backend run from the same working directory would write into the same folder dev/test use unless launched from an isolated working directory; (2) YouTube sync and real Google OAuth have no backend-level test-double seam reachable from outside the process, so both must be explicitly excluded from E2E scope (already covered by existing mocked backend tests) rather than attempted.

---

## 2. Existing testing infrastructure

**Confirmed** — No `playwright` or `@playwright/test` dependency exists in root `package.json`, `backend/package.json`, or either lockfile. The only lockfile hits for the string "playwright" are optional `peerDependenciesMeta` entries belonging to Vitest's own browser-mode feature (`package-lock.json` ~line 6315-6337) — not installed packages, not evidence of any E2E usage.

**Confirmed** — No `playwright.config.{ts,js}` and no `e2e/`/`tests/e2e/` directory exists anywhere in the repo (repo-wide glob, zero matches).

**Confirmed** — No other browser-automation tool (Puppeteer, Selenium, Cypress, WebdriverIO) is a real dependency anywhere.

**Confirmed — frontend test runner**: Vitest, `environment: "jsdom"`, setup file `src/test/setup.ts`. `vitest.config.ts` explicitly excludes `backend/**`, with an inline comment that the two suites must never race against the same backend test database.

**Confirmed — backend test runner**: Vitest, `environment: "node"`, setup file `backend/tests/setup.ts`, `fileParallelism: false` (`backend/vitest.config.ts:7`, comment: "tests share one Postgres database; avoid cross-file races").

**Confirmed — npm scripts, verbatim**:
- Root: `"test": "vitest run"`, `"test:watch": "vitest"`.
- Backend: `"test": "dotenv -e .env.test -- vitest run"`, `"test:watch": "dotenv -e .env.test -- vitest"`, `"prisma:migrate:test": "dotenv -e .env.test -- prisma migrate deploy"`.

**Confirmed — GitHub Actions**: exactly one workflow, `.github/workflows/deploy.yml` — a GitHub Pages static-deploy pipeline (`checkout` → `setup-node@v4` Node 20 → `npm ci` → `npm run build` → Pages deploy steps), triggered on push to `main` and manual dispatch. **No test step, no lint step, no E2E/Playwright reference at all.** This means CI currently provides zero regression safety net beyond the build itself — relevant to the roadmap in §14.

**Confirmed — existing test precedent for account provisioning**: `backend/tests/helpers.ts` creates Admin (`createAdminDirectly`, line 77) and Brand (`createBrandDirectly`, line 96) test users via **direct Prisma inserts**, bypassing HTTP — explicitly commented "Admins are never created over HTTP, mirrors the real bootstrap script." Creator accounts are created via the real `/api/auth/register` endpoint (`registerCreatorViaHttp`, line 58). `makeAgent()` (line 42) demonstrates the required CSRF dance for any client: `GET /api/health` first to receive the `csrf_token` cookie, then echo it as the `X-CSRF-Token` header on every mutating request. This is directly reusable precedent for E2E account provisioning (§6).

---

## 3. Windows/browser feasibility results

**Confirmed** — `node --version` → `v26.13.1`. `npm --version` → `11.20.0`.

**Confirmed** — Disk free on `C:` ≈ 90.4 GB free of ~181.5 GB total. Total physical RAM ≈ 31.7 GB, matching the stated 32GB spec. Both are comfortably sufficient for Playwright + browser binaries (a few hundred MB per engine) running alongside the existing dev stack (frontend + backend + Postgres).

**Confirmed** — A Playwright Chromium cache already exists at `C:\Users\HP\AppData\Local\ms-playwright\chromium-1255\` (with `chrome-win64\`, an `INSTALLATION_COMPLETE` marker, and `ffmpeg-1013\`) — leftover from an unrelated prior global/npx Playwright use on this machine. This is **not currently usable** from this repo, since no `playwright` npm package exists in any `node_modules` here to reference it; it means that once `@playwright/test` is installed, the download step (`npx playwright install`) may be a no-op or much faster than a cold install, but that has not been tested.

**Unverified (explicitly, not claimed as working)** — A real `chromium.launch()` call was **not** attempted, because doing so would have required either installing the `playwright` package (prohibited this task) or finding it pre-installed (it isn't). The cached binary being complete is a positive signal, not proof of a working launch. **Phase 1 must perform a real, minimal "can we launch a browser" smoke test before building anything else on top of it.**

**Confirmed** — No other browser automation tool is configured to use as an alternative verification path in this environment.

**Confirmed (architectural fact)** — `@playwright/test` runs fully independently of Playwright MCP. Playwright Test is a standalone Node.js test runner and library with its own CLI, config format, and `test()`/`expect()` API; it has no runtime dependency on the Model Context Protocol. MCP is a separate, optional server that exposes browser actions as LLM tool calls for interactive/exploratory driving — a full Playwright Test suite can be installed, configured, and run with zero MCP involvement.

**Confirmed — no Playwright MCP reachable from this session**: the tools available in this environment were enumerated and contain no browser/Playwright-provided tool; a `ToolSearch` for "playwright browser" returned no matching deferred tools either, ruling out a lazily-loaded one. No `.mcp.json`/`claude_desktop_config.json` referencing Playwright was found within several directory levels under the user profile. (**Unverified**: cannot rule out a differently-named or machine-wide config entirely outside the paths checked — zero positive evidence was found, which is the strongest claim that can honestly be made.)

---

## 4. Application startup requirements

**Confirmed — backend entry point**: `backend/src/server.ts:1-8` calls `createApp()` then `app.listen(env.PORT, ...)`. `PORT` defaults to `4000` (`backend/src/config/env.ts:5`), itself overridable via env.

**Confirmed — middleware order**: `backend/src/app.ts:25-41` — `cors()` → `express.json()` → `cookie-parser` → session middleware → CSRF bootstrap → `requireCsrf` → routers → 404 handler → error handler. `trust proxy` is set to `1`. No *global* rate limiter; `backend/src/middleware/rate-limit.ts` is applied selectively only on `auth.routes.ts` and `campaign-inquiries.routes.ts` — **relevant for E2E test design**: repeatedly hitting login or the public inquiry form in a tight test loop can trip these limits (mitigated in tests by `isTest` raising the ceiling, per `rate-limit.ts:15,48` — an E2E config would need the equivalent).

**Confirmed — required env vars (names only, zod-validated at startup, fails fast)**: `DATABASE_URL`, `SESSION_SECRET` (min 32 chars), `CSRF_SECRET` (min 32 chars), `FRONTEND_ORIGIN` (valid URL). **Optional**: `NODE_ENV` (enum `development|test|production`, default `development`), `PORT` (default `4000`), `GOOGLE_CLIENT_ID`, `YOUTUBE_API_KEY`. Frontend-side (root `.env.example`): `VITE_API_URL`, `VITE_GOOGLE_CLIENT_ID`. `backend/.env.test.example` confirms the existing test config forces `NODE_ENV=test`, `PORT=4001`, and a distinct `DATABASE_URL` pointed at `creator_league_test`.

**Confirmed — frontend→backend URL**: `src/services/api-client.ts:1` — `const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000"`. No Vite dev-server proxy; the frontend calls the backend's absolute origin directly and relies on CORS.

**Confirmed — CORS**: `backend/src/app.ts:30-35` — `cors({ origin: env.FRONTEND_ORIGIN, credentials: true })`, a single allowed origin from one env var, credentials explicitly allowed. **E2E implication**: whichever env file starts the E2E backend must set `FRONTEND_ORIGIN` to exactly wherever Playwright's `baseURL` serves the frontend, or the browser will reject every cross-origin request.

**Confirmed — session/cookie behavior**: `backend/src/middleware/session.ts` — cookie name `cl_session`, `connect-pg-simple`-backed against the same Postgres database, table `session`. No default `maxAge` → true browser-session cookie; `rolling: true` plus a 1-day store-side TTL cap; "remember me" sets a 14-day `maxAge` via `applyRememberMe()`. `secure`/`sameSite` are `isProduction`-gated (`secure:false, sameSite:"lax"` in dev/test — correct for local, plain-HTTP Playwright runs). This model is directly compatible with Playwright's standard `storageState` pattern (§6).

**Confirmed — CSRF**: stateless double-submit scheme (`backend/src/middleware/csrf.ts`). A non-httpOnly `csrf_token` cookie is issued on any request lacking a valid one; `requireCsrf` rejects any mutating request unless the `X-CSRF-Token` header matches the cookie and both pass an HMAC check. **The frontend's `api-client.ts` already handles this transparently** (reads the cookie, attaches the header on every mutating call) — Playwright tests driving the real UI need **zero** extra CSRF handling. Only pure API-level tests that bypass the UI (e.g. Playwright's `request` context) need to manually GET any endpoint first and echo the cookie back as a header.

**Confirmed — file storage location**: `backend/src/utils/file-storage.ts:18` — `path.resolve(process.cwd(), "storage", "payment-evidence")`, **hardcoded, not env-configurable**. Confirmed git-ignored (`backend/.gitignore`, explicit `storage/` entry). Filenames are always server-generated UUIDs; never served via `express.static`; all reads go through an authenticated, ownership-checked streaming route. **This path not being configurable is the single architectural gap most relevant to E2E isolation** — see §9 and §15.

**Confirmed — dev-start scripts, verbatim**: frontend root `"dev": "vite"` (default port `5173`); backend `"dev": "dotenv -e .env -- tsx watch src/server.ts"`. The existing `dotenv -e <file> -- <command>` pattern used for `.env`/`.env.test` extends naturally to a future `.env.e2e`.

**Confirmed — no external calls on mere startup**: nothing in `createApp()`/`server.ts` performs any outbound network call at boot; Google token verification and YouTube sync are both invoked only on-demand from specific request handlers (§11).

---

## 5. E2E database isolation assessment

**Confirmed — schema inventory**: `backend/prisma/schema.prisma`, datasource env var `DATABASE_URL`. 29 models spanning auth (`User`, `ExternalAuthAccount`, `Session`), creator/social (`CreatorProfile`, `CreatorSocialAccount`, `SocialMetricSubmission`), brand (`BrandProfile`, `BrandInvitation`), campaign lifecycle (`Campaign`, `CampaignReview`, `CampaignDeliverable`, `CampaignApplication`, `CampaignParticipant`, `Submission`, `SubmissionVersion`, `SubmissionReview`), finance — creator-payout side (`CreatorReferral`, `Wallet`, `Payment`, `CreatorScore`), Phase 8 billing — brand-payment-in side (`Invoice`, `InvoiceLineItem`, `UploadedFile`, `PaymentSubmission`, `IncomingPayment`, `BankInstructions`), the public funnel (`CampaignInquiry`), plus `AuditLog`, `Notification`.

**Confirmed — migrations**: 12 hand-authored migration directories (`20261214223000_init` through `20261224000000_add_campaign_inquiries`) plus `migration_lock.toml`. The newest migration's header comment explicitly documents *why* it's hand-authored: the dev database hit schema drift that would otherwise require a forbidden `prisma migrate reset`.

**Confirmed — documented drift, re-verified live in this audit (read-only)**: ran `prisma migrate status` against both existing env files (an explicitly read-only Prisma command, confirmed safe by project precedent in `docs/CREATOR_LEAGUE_V1_END_TO_END_READINESS_AUDIT.md:176-186`):
- Against `.env.test` (`creator_league_test`): *"12 migrations found... Database schema is up to date!"*
- Against `.env` (`creator_league_dev`): *"12 migrations found. Following migration have not yet been applied: 20261224000000_add_campaign_inquiries."*

This exactly matches the previously documented drift state — confirmed current, not stale information.

**Assessment — can `creator_league_e2e` be created safely?**
1. **Yes (Recommendation, high confidence)**. It would be a brand-new, empty database, independent of both the dev DB's drift and the test DB's state. Creating it is one `CREATE DATABASE creator_league_e2e;` — a Postgres metadata operation, not a write to any existing app database. **Not performed in this audit.**
2. **Safe initialization (Recommendation)**: a new `backend/.env.e2e` (not created here) with its own `DATABASE_URL` pointed at `creator_league_e2e`, then `prisma migrate deploy` against that URL — the same non-destructive command the project's own `prisma:migrate:test` script already uses. This applies all 12 migrations cleanly with no reset needed, since there is no pre-existing state to conflict with.
3. **Does dev-DB drift affect a fresh E2E DB?** No (**Assumption**, reasoned from evidence, not separately tested): drift arises from a mismatch between an already-mutated database's migration-history row and the current migration files — it is a property of that one database's history, not of the SQL files themselves. The test database, also fresh at its own creation, proves this by applying all 12 migrations cleanly.
4. **NODE_ENV decision requiring user approval**: `config/env.ts`'s `NODE_ENV` zod enum currently only allows `development | test | production` (line 4). Adding a literal `"e2e"` value would be an actual code change — out of scope for this read-only audit, and a decision for the user. The no-code-change alternative: keep `NODE_ENV=test` for the E2E env (reusing the existing `isTest` gate for rate-limit relaxation) while pointing `DATABASE_URL` at `creator_league_e2e` via a dedicated `.env.e2e` file.
5. **Guardrails against accidentally hitting dev/test (Recommendation)**: (a) adopt the identical pattern `backend/tests/setup.ts` already enforces — a hard startup assertion that `DATABASE_URL` contains `"e2e"` before any E2E setup/teardown touches data, refusing otherwise; (b) always use a dedicated `.env.e2e`, never reuse `.env`/`.env.test`; (c) the name `creator_league_e2e` shares no substring with `"test"` or `"dev"` in either direction, so if an env mixup ever pointed the *existing* test suite's own guard (`DATABASE_URL.includes("test")`, `backend/tests/setup.ts`) at the E2E database by mistake, that guard would correctly refuse to run — an incidental, valuable protection already present in the codebase today.
6. **Existing full-wipe reset mechanism (Confirmed)**: `backend/tests/setup.ts:1-68` — two hard guards (`NODE_ENV==="test"` and `DATABASE_URL.includes("test")`) gate a `prisma.$transaction([...])` of ~27 FK-ordered `deleteMany()` calls, run in both `beforeAll` and `afterEach`. This is the template an E2E reset utility should mirror (with `"e2e"` guards instead), but E2E tests should almost always run this *between test files/suites*, not after every single test (Playwright suites tend to build up realistic multi-step state across a test; full-wipe-per-test is the Vitest/Supertest pattern, not necessarily the right one for UI journeys — see §11).
7. **Test-data generation approach (Recommendation)**: fixed seed identities (Admin, Brand A/B, Creator A/B — see §6) via a one-time setup script against the E2E DB only; everything else (campaigns, applications, submissions, invoices) should be created **through the real application workflows** (API-assisted setup calls or real UI steps) rather than direct DB inserts, so tests exercise real server-side logic and stay resilient to schema changes. Direct-Prisma shortcuts should be reserved only for the handful of states that have no UI path to create them (e.g. Admin accounts, mirroring `backend/tests/helpers.ts`).
8. **Preventing the existing backend test suite from interfering (Confirmed mechanism already exists)**: the existing Supertest suite already refuses to run against anything but a `DATABASE_URL` containing `"test"` — as long as the E2E database's name/URL never contains that substring (which `creator_league_e2e` doesn't), the two suites cannot cross-contaminate even if someone runs them concurrently with misconfigured env files.

**Unverified**: whether the local Postgres instance currently has `CREATEDB` privilege for the account used in the existing connection strings was not tested — no `CREATE DATABASE` was attempted, per the audit's hard prohibition.

---

## 6. Authentication and account strategy

**Confirmed — Creator self-registration**: `backend/src/modules/auth/auth.routes.ts:24-38`, `auth.service.ts:19-60` — requires name/email/password/countryRegion/X-profile-URL, creates `User`+`CreatorProfile`+required X social-account row, then `req.session.regenerate()` and sets `session.userId`. No admin step required.

**Confirmed — Brand accounts are invitation-only, no exceptions**: `backend/src/modules/admin/invitations.service.ts:11-45` (raw token returned once at creation, only its hash persisted, 7-day TTL), `:128-196` (`findValidInvitationByToken` checks status + expiry; `acceptBrandInvitation` creates `User{role:"BRAND"}`+`BrandProfile` transactionally and flips the invitation to `ACCEPTED`). No public Brand self-registration route exists anywhere in `auth.routes.ts`.

**Confirmed — session/role enforcement has no bypass**: `cl_session` cookie only ever stores `SessionData.userId` server-side (`session.ts:81-85`); `requireAuth` (`middleware/require-auth.ts:28-53`) reloads the user **fresh from the DB** on every request and rejects if `!user.isActive` — `req.user.role` is always DB-sourced, never client-sent. `requireRole`/`requirePermission` (`middleware/require-role.ts`) are default-deny allowlists run after `requireAuth`. No test-mode shortcut, header, or bypass of auth/CSRF/ownership was found anywhere in this chain. The only test-specific hook found (`isTest`, `config/env.ts:45`) merely raises the rate-limit ceiling for the existing Supertest suite — it never weakens a security check.

**Recommendation — provisioning the 5 fixed E2E identities (Admin, Brand A, Brand B, Creator A, Creator B)**:
- **Admin**: no UI path exists to create one (by design) — provision via a one-time direct-Prisma setup script against `creator_league_e2e` only, mirroring `backend/tests/helpers.ts`'s `createAdminDirectly()`.
- **Brand A / Brand B**: script a seed invitation, then drive the *real* `acceptBrandInvitation` service call (or the real HTTP accept-invite endpoint) rather than a raw row insert — this exercises the real invitation-acceptance path once per identity while still being a one-time setup cost, not a per-test cost.
- **Creator A / Creator B**: provision via the real `/api/auth/register` HTTP endpoint — cheap, and exercises the real registration flow.
- All five logins should then be captured once via Playwright's `storageState`: log in through the real `/api/auth/login` (or accept-invite) flow, save the authenticated cookie jar to e.g. `e2e/.auth/{admin,brandA,brandB,creatorA,creatorB}.json`, and have spec files load the matching file into a fresh `browser.newContext({ storageState })`. This never bypasses production authorization — every identity is created and authenticated through real code paths; it only avoids repeating the UI login in every single test.

**Confirmed — context isolation is sufficient**: `browser.newContext()` instances do not share cookies/storage by default. Per-role `storageState` files plus separate contexts are sufficient to prevent session leakage between roles. Tests asserting tenant isolation (e.g. "Brand A cannot see Brand B's invoice") must open **two contexts within the same test**, since sequential tests reusing one context would otherwise share state across test boundaries.

**Decision requiring user approval**: whether to extend `config/env.ts`'s `NODE_ENV` enum to include `"e2e"` (a real code change, not performed in this audit) versus reusing `"test"` for the E2E environment (§5, item 4) — this affects how cleanly E2E and the existing backend test suite's guards stay distinguishable at the application-config level, not just the database-name level.

---

## 7. Full test-case inventory

Grounded directly in source (route files, service files, Prisma schema, and page components — not assumed from documentation). ID prefixes: `PUB` (Public Website), `CRE` (Creator Portal), `BRD` (Brand Portal), `ADM` (Admin Portal), `XPT` (cross-portal, §8).

### 7A. Public Website

| Test ID | Portal(s) | Preconditions | Role | Steps | Expected UI | Expected backend/DB | Cleanup | Priority | Layer |
|---|---|---|---|---|---|---|---|---|---|
| PUB-001 | Public | None | Anon | Load `/` | All sections render, including the new Task-49 Brands section | None | None | P0 | UI |
| PUB-002 | Public | None | Anon | Click "Creators"/"Brands" nav items | Scrolls to section (same-page button, confirmed via `src/constants/navigation.ts`/`sections.ts`) | None | None | P1 | UI |
| PUB-003 | Public | None | Anon | Click "Join as a Creator" CTA | Navigates to `/join` | None | None | P0 | UI |
| PUB-004 | Public | None | Anon | Visit `/login` | Login form + Google button render | None | None | P0 | UI |
| PUB-005 | Public | None | Anon | Visit `/join` | Registration form + Google renders | None | None | P0 | UI |
| PUB-006 | Public | None | Anon | Fill valid brief on `/start-campaign`, submit | Success card + reference id | `CampaignInquiry` row + `AuditLog` entry created | Delete inquiry row | P0 | Both |
| PUB-007 | Public | None | Anon | Submit with invalid/missing fields | Inline Zod errors, no submission | No row created | None | P0 | UI |
| PUB-008 | Public | None | Anon | Populate hidden honeypot field (via `page.evaluate`, not naturally reachable by a real user), submit | Generic error shown, no success state | 400, no row created (`assertNotSpam`) | None | P1 | API |
| PUB-009 | Public | None | Anon | Submit identical inquiry twice | **Both succeed** — not blocked | Two rows created, both flagged `isPossibleDuplicate:true` for Admin | Delete both rows | P1 | API |
| PUB-010 | Public | None | Anon | Visit an unknown path | Renders `NotFoundPage` with a link home | None | None | P1 | UI |
| PUB-011 | Public | None | Anon | Visit legacy `/projects`, `/creators` routes | Redirects to `/` and scrolls to the matching section | None | None | P2 | UI |
| PUB-012 | Public | None | Anon, mobile viewport | Open hamburger menu, navigate | Drawer opens with Creators/Brands/etc., closes on selection | None | None | P1 | UI |
| PUB-013 | Public | None | Anon | Exceed inquiry rate limit outside a relaxed test config | 429 after threshold | No further rows beyond the limit | None | P2 | API |

**Gap, not a test**: a real "duplicate submission is rejected" test should **not** be written — the actual behavior is an admin-facing duplicate flag, not a block. Honeypot cannot be exercised through ordinary pointer/keyboard interaction (it's a hidden, non-focusable field) — it must be an API-level or `page.evaluate()`-driven test, not a naturalistic UI flow.

### 7B. Creator Portal

| Test ID | Portal(s) | Preconditions | Role | Steps | Expected UI | Expected backend/DB | Cleanup | Priority | Layer |
|---|---|---|---|---|---|---|---|---|---|
| CRE-001 | Creator | None | Anon | Register via `/join` with valid data + required X URL | Account created, redirected into portal | `User`+`CreatorProfile` created, session set | Delete test creator | P0 | Both |
| CRE-002 | Creator | None | Anon | Register with weak password / missing X URL | Inline validation errors | No account created | None | P0 | UI |
| CRE-003 | Creator | Registered | Creator | Log in | Redirect to `/app/creator` | Session established | Logout | P0 | Both |
| CRE-004 | Creator | Incomplete onboarding | Creator | Visit any non-profile `/app/creator/*` route | Force-redirected to profile | None | None | P1 | UI |
| CRE-005 | Creator | Logged in | Creator | Edit profile, add social accounts | Saves; completeness meter updates | Profile/social rows updated | Revert | P1 | Both |
| CRE-006 | Creator | YouTube account added | Creator | Click "Sync from YouTube" | Stats update, API-verified badge | `METRICS_API_VERIFIED` set — **requires a mocked `fetch`; never call the real YouTube API** | None | P2 | API (mocked network) |
| CRE-007 | Creator | Logged in | Creator | Submit manual stats, non-YouTube platform | Shown pending/self-reported | `SocialMetricSubmission` `PENDING` | Delete row | P2 | Both |
| CRE-008 | Creator | Active campaign exists | Creator | Browse Discover tab | Lists open campaigns | None | None | P0 | UI |
| CRE-009 | Creator | Campaign exists | Creator | Open campaign detail | Full requirements/budget shown, no guarantee implied | None | None | P1 | UI |
| CRE-010 | Creator | Open campaign, not applied | Creator | Apply via dialog | Status shows PENDING | `CampaignApplication` `PENDING` created | Delete/withdraw | P0 | Both |
| CRE-011 | Creator | Already applied (any status — PENDING, ACCEPTED, REJECTED, or WITHDRAWN) | Creator | Attempt to apply again (API-level) | — | 409 "You have already applied to this campaign," every time — the `@@unique([campaignId, creatorProfileId])` constraint is status-independent; there is no re-apply/re-open path at any status (confirmed via `applications.service.ts:1-43`, §0 item 3) | None | P0 | API |
| CRE-012 | Creator | Application ACCEPTED | Creator | View My Campaigns | ACCEPTED badge; participant access granted | `CampaignParticipant` created | None | P0 | Both |
| CRE-013 | Creator | Application REJECTED | Creator | View status | REJECTED badge, no participant access | None | None | P1 | UI |
| CRE-014 | Creator | Pending application | Creator | Withdraw (verify a UI control exists before writing as UI — may be API-only) | WITHDRAWN status | `withdrawnAt` set; confirm withdrawal is **terminal and permanent** — the creator can never re-apply to this campaign afterward (see CRE-011/§0 item 3), so the test should explicitly assert a subsequent apply attempt still 409s | None | P2 | Both |
| CRE-015 | Creator | Not a participant on campaign X | Creator | Attempt deliverable access via API | 403/404, no data leaked | None | None | P0 | API |
| CRE-016 | Creator | Active participant | Creator | Submit deliverable (postUrl+platform) | Shows submitted | `Submission`+`SubmissionVersion` v1 created | Delete | P0 | Both |
| CRE-017 | Creator | Submission `CHANGES_REQUESTED` | Creator | Resubmit | New version shown as current; old moves to history | New `SubmissionVersion`, incremented | Delete | P1 | Both |
| CRE-018 | Creator | Submission in a non-resubmittable state | Creator | Confirm no resubmit control shown; verify backend also rejects | No form rendered; API rejects if attempted anyway | None | None | P1 | Both |
| CRE-019 | Creator | Submission has review comments | Creator | View feedback | Reviewer role + comments shown | None | None | P2 | UI |
| CRE-020 | Creator | Payment records exist | Creator | View Earnings | Summary by currency + history | Matches `Payment` rows (read-only) | None | P1 | UI |
| CRE-021 | Creator | No payment records | Creator | View Earnings | Empty state | None | None | P2 | UI |
| CRE-022 | Creator | Logged in | Creator | Attempt to redeem own referral code | Blocked | 400 self-referral rejection | None | P1 | API |
| CRE-023 | Creator A+B | Both registered | Creator A/B | B redeems A's code | Succeeds once | `CreatorReferral` row created | Delete | P0 | Both |
| CRE-024 | Creator A+B | A referred B | Creator B | Re-redeem / create mutual loop | Blocked | 409, mutual-loop/duplicate check enforced | None | P1 | API |
| CRE-025 | Creator | No wallet | Creator | Add wallet address | Appears, marked primary if first; **confirm no private-key/seed field anywhere in the form** | `Wallet` row created | Delete | P1 | Both |
| CRE-026 | Creator | Logged in | Creator | Log out | Redirected to public site | Server-side session destroyed | None | P0 | Both |
| CRE-027 | Creator | Session invalidated elsewhere (e.g. password change) | Creator | Reload/navigate | Redirected to `/login` | 401 from `/api/auth/me` | None | P1 | API |

### 7C. Brand Portal

**Correction to the task brief's own premise**: Brand self-serve campaign **drafting is real**, not read-only review of Admin-created campaigns. Confirmed via `backend/src/modules/campaigns/brand-campaigns.routes.ts:82-131` (`POST /`, `PATCH /:id`, `POST /:id/submit`, `POST /:id/withdraw`) and `campaign-review-lifecycle.ts:10-21,51` (state machine `DRAFT → PENDING_REVIEW → {APPROVED|REJECTED|CHANGES_REQUESTED}`, edits only allowed in `DRAFT`/`CHANGES_REQUESTED`). Admin's review approval (`POST /:id/review`) and campaign activation (`POST /:id/status`) are confirmed as two genuinely separate steps — approving a review does not itself activate the campaign.

| Test ID | Portal(s) | Preconditions | Role | Steps | Expected UI | Expected backend/DB | Cleanup | Priority | Layer |
|---|---|---|---|---|---|---|---|---|---|
| BRD-001 | Brand | Valid, unexpired invitation | Anon→Brand | Accept invite, set password | Redirected into portal, authenticated | `User`+`BrandProfile` created, invitation `ACCEPTED` | Delete | P0 | Both |
| BRD-002 | Brand | BRD-001 | Brand | Log in | Lands on `/app/brand` | Session set | Reuse | P0 | Both |
| BRD-003 | Brand | Logged in | Brand | View dashboard | Real stats render, no fabricated data | 200 | — | P1 | UI |
| BRD-004 | Brand | None | Brand A | Create draft campaign | Appears in own list only | `reviewStatus=DRAFT`, `brandId` server-resolved from session | Delete | P0 | Both |
| BRD-005 | Brand | BRD-004 | Brand A | Edit draft | Persists while editable | `canBrandEditCampaign` enforced server-side | same | P1 | API |
| BRD-006 | Brand | BRD-004 | Brand A | Submit for review | No longer editable | `reviewStatus=PENDING_REVIEW`; edit attempt now rejected | same | P0 | API |
| BRD-007 | Brand | BRD-006 | Brand A | Withdraw | Back to DRAFT, editable | `reviewStatus=DRAFT` | same | P2 | API |
| BRD-008 | Brand | Issued invoice exists | Brand A | View billing page | Invoice + status; bank instructions or "contact administrator" placeholder | 200 | — | P1 | UI |
| BRD-009 | Brand | BRD-008 | Brand A | Upload JPG/PNG/PDF evidence + metadata | Shows pending | `PaymentSubmission` + file row created on disk | Delete | P0 | Both |
| BRD-010 | Brand | Submission forwarded to Brand A (`requiresBrandApproval=true`) | Brand A | Approve/reject forwarded submission | UI reflects decision | Status updates via submission service | Revert | P0 | Both |
| BRD-011 | Brand A, Brand B | Each has own invoice | Brand B | Attempt to fetch Brand A's invoice by ID | 404 (not 403 — doesn't reveal existence) | `invoice.brandId !== brandId` check | — | P0 | API |

### 7D. Admin Portal

| Test ID | Portal(s) | Preconditions | Role | Steps | Expected UI | Expected backend/DB | Cleanup | Priority | Layer |
|---|---|---|---|---|---|---|---|---|---|
| ADM-001 | Admin | None | Anon | Hit any `/app/admin/*` route | Redirected | 401/403 server-side regardless of frontend guard | — | P0 | Both |
| ADM-002 | Admin | — | Creator/Brand | Hit an admin-only endpoint directly | Rejected | `requireRole("ADMIN")` 403 | — | P0 | API |
| ADM-003 | Admin | — | Admin | View unpaginated `/creators` and paginated `/creators/search` | Both render | Unpaginated route keeps byte-for-byte flat shape (picker-dropdown regression guard) | — | P1 | API |
| ADM-004 | Admin | — | Admin | Same for `/brands` | same | same | — | P1 | API |
| ADM-005 | Admin | — | Admin | Create brand invitation | One-time copyable link shown | `BrandInvitation` + audit entry; raw token never persisted | Delete | P0 | Both |
| ADM-006 | Admin | Pending invitation | Admin | Revoke | Marked REVOKED | Re-revoke attempt → 409 | — | P1 | Both |
| ADM-007 | Admin | Invitation past `expiresAt`, still PENDING | Admin | List invitations | Shown "expired" | Computed on read only; DB row unchanged | — | P1 | API |
| ADM-008 | Admin | Inquiry submitted | Admin | Review at inquiry detail page | Renders | — | — | P1 | UI |
| ADM-009 | Admin | Brand draft at PENDING_REVIEW | Admin | Approve review | Shows APPROVED; campaign status unchanged | `reviewStatus=APPROVED` only — activation is separate | — | P0 | Both |
| ADM-010 | Admin | ADM-009 | Admin | Activate campaign | Goes live/visible to creators | `CampaignStatus` transitions | — | P0 | Both |
| ADM-011 | Admin | Pending application | Admin | Accept/reject | Status updates | `decideApplication` | — | P0 | Both |
| ADM-012 | Admin | Accepted application | Admin | Assign/remove participant | List updates | Reason required on remove | — | P1 | API |
| ADM-013 | Admin | Submission exists | Admin | Review (approve/reject/forward) | Updates; forwards to Brand only if `requiresBrandApproval` | Branches on campaign flag | — | P0 | Both |
| ADM-014 | Admin | Pending brand payment submission | Admin | Verify | Invoice status recalculates | `IncomingPayment` created; `UNPAID→PARTIALLY_PAID/PAID` | Revert | P0 | Both |
| ADM-015 | Admin | same | Admin | Reject with reason | Rejected, amount untouched | No `IncomingPayment`; reason persisted | — | P0 | Both |
| ADM-016 | Admin | — | Admin | Record direct payment (no submission) | Marked admin-recorded | `IncomingPayment` with no linked submission | Revert | P1 | API |
| ADM-017 | Admin | Creator payment exists | Admin | Update status | Valid transitions only (`PENDING→PROCESSING→PAID/FAILED`) | Invalid transition rejected | Revert | P0 | Both |
| ADM-018 | Admin | Referral exists | Admin | View referrals panel | Renders | — | — | P2 | UI |
| ADM-019 | Admin | AuditLog rows exist | Admin | View audit log | Read-only, no mutation controls | GET-only route | — | P1 | UI |
| ADM-020 | Admin | — | Admin | Configure bank instructions per currency | Saved | Upserted | Revert | P2 | API |
| ADM-021 | Admin | Creator/Brand account | Admin | Deactivate then reactivate | Mid-session block, then restore; existing campaigns/payments untouched | `User.isActive` toggled only, confirmed no cascade | Revert | P0 | Both |

**Gap, not a test**: there is no endpoint for an Admin to act on another Admin account — deliberate, confirmed by code comment; don't test for it.

---

## 8. Cross-portal workflow coverage

All seven journeys from the task brief are confirmed real, end-to-end-testable workflows — none required reframing around a missing capability.

| Test ID | Journey | Roles involved | Key assertion |
|---|---|---|---|
| XPT-001 | Public inquiry → Admin review | Anon→Admin | Inquiry persists; never auto-creates a `Campaign` or `BrandProfile` |
| XPT-002 | Admin invitation → Brand account access | Admin→Brand | Brand gains access only after accepting; no self-registration path exists |
| XPT-003 | Brand drafts campaign → submits → Admin approves review → Admin activates | Brand→Admin | Review approval and activation are two independent server actions |
| XPT-004 | Creator applies → Admin accepts → participation granted | Creator→Admin | `CampaignApplication`→`CampaignParticipant`, duplicate-apply blocked |
| XPT-005 | Creator submits → Admin reviews/forwards → Brand approves (when `requiresBrandApproval`) | Creator→Admin→Brand | Brand never sees a submission before Admin forwards it |
| XPT-006 | Brand uploads payment evidence → Admin verifies/rejects → Brand sees updated status | Brand→Admin | Verify creates `IncomingPayment` + recalculates invoice; reject never touches paid amount |
| XPT-007 | Admin records creator payment → Creator sees it in earnings | Admin→Creator | Read-scoped by creator id, no cross-creator leakage |

Each of these is P0 and should be implemented as a **Playwright UI journey** (the whole point is proving the real multi-role handoff through actual screens), each ideally backed by an equivalent faster API-level integration test for the parts that don't require visual confirmation.

---

## 9. Security and negative testing strategy

**Confirmed, server-side enforcement (not UI-only)**:
- Tenant isolation: `billing/payment-submissions.service.ts:31-33` and `billing/evidence.service.ts:34-45` scope every invoice/evidence lookup by the authenticated `brandId`, never the URL/body — confirmed by reading the actual comparison code, with an explicit comment ("checked here, not inferred from the URL").
- CSRF: `middleware/csrf.ts:64-85` rejects any mutating request missing/mismatching the token — trivially testable at the API level by omitting the header.
- Invitation expiry: expired/invalid/wrong-status tokens all collapse to the same generic 400 message, both on preview and accept.
- Role protection: uniform `requireRole(...)` default-deny allowlists after `requireAuth`, not route-specific exceptions (sampled across several route files, not exhaustively traced to every single route — flagged as **Unverified** for 100% route coverage, though the mechanism itself is structurally uniform).
- Logout/session invalidation: `req.session.destroy()` + cookie clear is a genuine server-side session kill, not just a client-side cookie clear; password change deletes every other session row for that user in one transaction.

**Recommendation — layering**: UI-only negative tests **cannot** prove backend security; they only prove the frontend reacts correctly to a 401/403 it receives. The existing Supertest suite (~476-481 tests across 28 files — see §0 for the corrected count) already covers much of this at the API level. Recommend: anonymous access, cross-role access, cross-tenant access, expired tokens, CSRF rejection, and session/logout invalidation should be **API-level tests** (fast, direct, authoritative), with Playwright adding only a thin UI smoke layer confirming a logged-out/wrong-role visitor lands on `/app/unauthorized` or `/login` rather than a blank/broken screen.

Negative cases to cover, by layer:
- **API-level (primary)**: anonymous→authenticated route, Creator→Admin op, Brand→Creator op, Brand A→Brand B record, Creator A→Creator B record, unauthorized campaign/submission mutation, access to a non-forwarded Brand submission, expired invitation token, CSRF header missing/mismatched, duplicate operations (re-apply, re-redeem referral, re-revoke invitation), invalid state transitions (e.g. activate a campaign still in review, pay-status transition skipping a step).
- **UI-level (secondary, confirms frontend handling only)**: redirect-on-401 behavior, route-guard redirect to `/app/unauthorized`, disabled/hidden controls when a state doesn't permit an action (e.g. no resubmit button outside `CHANGES_REQUESTED`).
- **File-upload specific**: invalid file signature disguised as an allowed extension, oversized file — see §10.

---

## 10. File-upload testing strategy

**Confirmed implementation**: `backend/src/modules/billing/brand-billing.routes.ts` mounts `multer({ storage: memoryStorage(), limits: { fileSize: MAX_EVIDENCE_FILE_BYTES, files: 1 } })` on the submit-proof route. `MAX_EVIDENCE_FILE_BYTES = 10 * 1024 * 1024` (`utils/file-storage.ts:26`). Magic-byte sniffing (`utils/file-signature.ts:18-32`, `sniffEvidenceFileType`) is hand-rolled — checks leading bytes against real JPEG/PNG/PDF signatures, explicitly ignoring client-sent MIME type and filename. A failed sniff rejects with 400 before any disk write. Storage path is hardcoded (`path.resolve(process.cwd(), "storage", "payment-evidence")`), git-ignored, with server-generated UUID filenames and a path-traversal defense on every read (`resolveStoragePath`). Authenticated retrieval always sets `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`; Brand route re-checks invoice ownership (§9); Admin route has no additional ownership restriction (by design — any admin can view any evidence).

**Recommendation — fixture files**: commit a handful of tiny (few-KB) valid JPEG/PNG/PDF binaries under a proposed `e2e/fixtures/` path (not created here). For the signature-mismatch negative case, a file named `evidence.jpg` containing plain text reliably triggers the sniff rejection. For oversized-file testing, generate a >10MB buffer **at test-run time** (`Buffer.alloc()`), never commit a large binary to the repo.

**Important architectural gap (Confirmed, carries into §15)**: the storage path is **not environment-configurable** — it's always `<cwd>/storage/payment-evidence`. An E2E backend process started from the same `backend/` working directory as dev/test would write into the exact same physical folder, differing only by database contents. **This must be resolved before Phase 1 is "done"** — either by adding an env-configurable `EVIDENCE_STORAGE_ROOT` (a real code change requiring user approval, not performed here) or by always launching the E2E backend from a distinct working directory so the relative path resolves elsewhere. Cleanup should then be "delete that one directory," never anything under the dev/test path. **Re-verified 2026-12-25 (§0 item 6)**: the directory is created automatically on first upload (`ensureStorageRoot()` → `mkdir(..., { recursive: true })`) — no manual provisioning step is needed either way, only the choice of an isolated working directory or root. No existing cleanup-on-completion code exists; a disposable directory makes whole-directory deletion the natural cleanup strategy.

---

## 11. External-service isolation strategy

**Confirmed — Google Sign-In**: `google.service.ts` uses `google-auth-library`'s `OAuth2Client.verifyIdToken` — real signature/audience/issuer/expiry verification, no test-mode bypass of any kind (`isGoogleSignInConfigured()` only toggles whether the *button* is offered, never a weaker auth path). **Recommendation**: exclude real Google OAuth from Playwright E2E entirely — it cannot be driven headlessly without a real Google account/credentials this project doesn't have. Rely on the existing mocked backend test for that code path; E2E should only confirm the button renders/is correctly disabled per `GET /api/auth/providers`.

**Confirmed — YouTube Data API sync**: `social/youtube.service.ts` calls native `fetch` directly to a real Google endpoint with a real API key — no dependency-injection seam reachable from outside the running backend process (unlike the existing Vitest suite, which mocks `fetch` in-process). **Recommendation**: exclude real YouTube sync from E2E scope for the same reason. A future enhancement (not implemented here, flagged as a decision for the user) could add an injectable fetch client for test/e2e environments, but that is a real backend code change outside this audit's scope.

**Confirmed — no other external-service risk exists**: no X/Twitter integration (permanently `enabled:false`, cost-based, confirmed in `auth.routes.ts`); no outbound email/SMS anywhere — the one notification system found (`backend/src/modules/notifications/`) is confirmed **in-app only** (DB rows, read/unread, listed via API), carrying zero external side-effect risk. *(Flag, not scope creep: this module's existence appears to postdate the CLAUDE.md summary available in this session, which frames "no notification system" as a Phase 6-era open item — this is a documentation/reality discrepancy worth someone reconciling separately, not something this audit will resolve.)* All Phase 4/8 payments are confirmed admin-recorded/admin-verified only — no payment-gateway integration anywhere, so there is no real-payment side effect to guard against.

---

## 12. Recommended Playwright architecture

**Location**: frontend-level configuration (a `playwright.config.ts` at the repo root, sibling to `vite.config.ts`), not nested inside `backend/` — Playwright drives the browser against the frontend's served origin; the backend is a dependency the config's `webServer`/global-setup orchestrates, not the thing being tested directly.

**Recommended directory structure (proposal only, not created)**:
```
e2e/
  playwright.config.ts
  fixtures/
    auth.fixture.ts        # per-role storageState-backed fixtures (admin, brandA, brandB, creatorA, creatorB)
    files/                 # tiny valid JPEG/PNG/PDF test fixtures
  setup/
    global-setup.ts        # one-time: verify e2e DB guard, run migrations if needed, seed the 5 identities
    global-teardown.ts     # optional full-wipe between CI runs
  pages/                   # Page Object Models — only for genuinely complex, reused flows (login, campaign form, billing upload)
  specs/
    public/
    creator/
    brand/
    admin/
    cross-portal/
    security/
  .auth/                   # storageState JSON files — NOT YET gitignored; re-verified 2026-12-25 (§0 item 7), root .gitignore has no rule for this today, must be added in Phase 1
```

**Key decisions**:
- **Page Object Models only where they earn their keep** — login, the multi-step campaign form, and the billing/evidence upload flow justify one each; a one-screen read-only page (e.g. audit log) does not need one.
- **Auth fixtures**: a custom Playwright fixture per role that loads the matching `storageState` file into a dedicated `browser.newContext()` — tests declare `test.use({ storageState: ... })` or consume a typed fixture, never re-login per test.
- **Database setup/cleanup**: API-assisted setup (hit real endpoints to create preconditions) is preferred over direct DB writes wherever a real endpoint exists, reserving direct Prisma access for the one-time identity seed (§6) and for the global `afterAll`/scheduled full-wipe between suite runs — not per-test, since Playwright specs often build multi-step state across several `test.step()`s.
- **Selectors**: prefer `getByRole`/`getByLabel`/`getByText` (matching the existing RTL convention already used throughout the Vitest suite) over CSS selectors; add `data-testid` only where accessible-role queries are ambiguous.
- **Failure artifacts**: `trace: 'on-first-retry'`, `screenshot: 'only-on-failure'`, `video: 'retain-on-failure'`, HTML reporter for local triage.
- **Projects**: a `chromium` desktop project as the baseline; add a mobile-viewport project (e.g. Pixel 5 emulation) scoped only to the responsive-nav/mobile-drawer tests already called out in §7A, not duplicating the entire suite across viewports.
- **Execution order**: tests that mutate shared, stateful business data (e.g. the cross-portal campaign lifecycle in §8) should run **sequentially within their own file/worker** (`fullyParallel: false` for that project, or `test.describe.serial()`), matching the same reasoning the existing backend suite already applies (`fileParallelism: false`) for shared-database safety. Tests that are genuinely data-isolated (most of §7A/7B/7C/7D's read-only or self-contained creates) can run in parallel workers.
- **Avoid overengineering**: no custom test-runner wrapper, no bespoke assertion library, no unnecessary abstraction layer between Playwright and the page — the existing team already works comfortably with Vitest + RTL conventions; Playwright Test's own idioms (`test`, `expect`, fixtures) should be used directly rather than wrapped.

---

## 13. Playwright MCP assessment

**Confirmed**: no Playwright MCP server is reachable from this session or discoverable in standard config locations (§3). This does not block anything — Playwright Test (the actual automated suite) has zero dependency on MCP.

**Recommendation — where MCP *would* add value, if later configured**: purely as an **interactive, exploratory aid** for a human or an agent manually probing a new or changed screen before committing it to a written Playwright spec (e.g., "let the agent click around the new Brands section and describe what it sees" during development) — never as a replacement for deterministic, repeatable `@playwright/test` specs, and never as a prerequisite the CI pipeline or any teammate needs installed to run the suite. This matches the task brief's own framing exactly: optional exploratory aid, not a dependency of the automated suite.

---

## 14. Phased implementation roadmap

| Phase | Scope | Dependencies | Expected coverage | Main risks | Completion criteria |
|---|---|---|---|---|---|
| **1. Infrastructure & isolated E2E environment** | Install `@playwright/test` + browsers; verify a real `chromium.launch()` succeeds; create `creator_league_e2e` + `.env.e2e`; resolve the evidence-storage-path isolation gap (§10); write the one-time identity-seed script; wire a minimal `playwright.config.ts` with `webServer` to boot frontend+backend against the E2E DB | User approval for DB creation, for the `NODE_ENV` enum decision (§6), and for the storage-path fix | 0 tests yet — pure scaffolding | The unverified browser launch (§3) failing for an unexpected reason; storage-path isolation being harder than expected if left unresolved | A single trivial Playwright test (e.g. "homepage loads") passes against the isolated E2E stack |
| **2. Auth & per-portal smoke tests** | Build the 5 `storageState` auth fixtures; one smoke test per portal confirming login + landing page for each role | Phase 1 | ~5-8 tests | Session/cookie quirks in headless mode vs real browser use | Each role can log in and reach their portal root via Playwright |
| **3. Individual portal functional journeys** | Implement the bulk of §7A-§7D (non-cross-portal) P0/P1 cases | Phase 2 | ~60-70 tests | Test flakiness from async UI states (toasts, dialogs) — mitigate with Playwright's auto-waiting + explicit `expect(...).toPass()` where needed | All P0 single-portal journeys green and stable across 3 consecutive runs |
| **4. Cross-portal business workflows** | Implement all 7 §8 journeys end-to-end | Phase 3 | 7 P0 journeys | Shared mutable state between steps — must run sequentially per journey (§12) | Each journey passes as one continuous multi-role test |
| **5. Security, negative & edge-case testing** | Implement §9 API-level negative tests (reusing Playwright's `request` context where convenient, or confirm overlap with existing Supertest coverage instead of duplicating it) + the thin UI-redirect smoke layer | Phase 4 | ~20-25 tests | Risk of falsely believing UI-only checks prove security — must stay API-grounded per §9 | Negative cases pass; no duplicate effort against the existing Supertest suite confirmed (~476-481 tests across 28 files — see §0) |
| **6. Responsive testing & full regression** | Add the mobile-viewport project for nav/drawer cases; run the full suite together for stability | Phase 5 | Full suite, 2 projects | Increased runtime; mobile-specific flakiness | Full suite green on both projects, acceptable total runtime |
| **7. E2E release-readiness report** | Summarize pass/fail history, flakiness, known gaps (Google/YouTube exclusions, any P2/P3 deferred) | Phase 6 | Documentation only | None beyond accurate reporting | A written readiness report exists and is reviewed |

---

## 15. Risks, blockers and prerequisites

- **Blocker-in-waiting**: a real Playwright `chromium.launch()` has not been verified in this environment (§3) — must be the very first action of Phase 1, before anything else is built on top of it.
- **Architectural prerequisite**: the hardcoded, non-configurable evidence-storage path (§10) must be resolved (env var or isolated working directory) before any file-upload E2E test can be trusted not to touch dev/test data — this is a real code change requiring user approval, not something this audit performed.
- **Decision prerequisite**: whether to extend `NODE_ENV`'s enum to include `"e2e"` or reuse `"test"` for the E2E environment (§5/§6) — affects how the application's own internal guards distinguish environments; needs a decision before Phase 1's env file is finalized.
- **Scope exclusion, not a blocker**: Google Sign-In and YouTube sync cannot be exercised end-to-end without either real credentials (unacceptable) or a new backend-level test-double seam (not built) — both must be explicitly out of E2E scope from day one, with the gap documented rather than silently skipped.
- **CI gap**: the only existing GitHub Actions workflow is a build-and-deploy pipeline with no test step of any kind (§2) — adding Playwright to CI is a separate, later decision outside this audit's scope, but the roadmap in §14 assumes local/manual runs first.
- **Rate limiting**: auth and campaign-inquiry routes have real rate limits (§4) that an E2E run must account for (either via the same `isTest`-style relaxation or careful pacing), or tests will intermittently fail for reasons unrelated to the feature under test.

---

## 16. Explicit items not verified

- A real Playwright browser launch (`chromium.launch()`) was not attempted — the npm package isn't installed, and installing it was prohibited this task. The cached Chromium binary being present is a positive signal only.
- Whether the local Postgres account has `CREATEDB` privilege was not tested.
- Full, per-route tracing of every single authorization check across the entire backend was not performed — the sampled files show a structurally uniform, correctly-enforced pattern, but an exhaustive route-by-route audit was out of scope.
- Whether any MCP server exists somewhere on this machine outside the specific config paths checked could not be fully ruled out — only the absence of positive evidence within the paths checked is confirmed.
- ~~The discrepancy between CLAUDE.md's "no notification system was built" framing and the real, found in-app `Notification` module/routes was noted but not reconciled~~ — **resolved 2026-12-25 (§0 item 2)**: `docs/CREATOR_PORTAL_AUDIT.md:811` independently confirms CLAUDE.md's claim is incorrect; a real, tested `Notification` system exists (`backend/tests/notifications.test.ts`). No further reconciliation needed on this point.

---

## Appendix: Final Git reconciliation

- **HEAD before**: `7961a488dfd3bd7bf647c5e9315ffa19c5a544c1`. **HEAD after**: unchanged (confirmed — no commit was made).
- **Working-tree counts before**: 339 total paths (167 untracked, 30 deleted, 142 modified).
- **Working-tree counts after**: 340 total paths (168 untracked, 30 deleted, 142 modified) — the sole delta is this one new report file.
- **Only file created**: `docs/CREATOR_LEAGUE_V1_E2E_TESTING_ARCHITECTURE_AUDIT.md` (this report).
- **Confirmed**: no application source file, test file, package.json, lockfile, environment file, database, or infrastructure file was modified, created, or deleted during this audit.
- **Confirmed**: no package was installed or uninstalled; no migration was run against any existing database (only the read-only `prisma migrate status` command was executed, against both existing env files, as documented in §5); no database was created; no commit, push, stash, reset, clean, or revert occurred; no existing process was stopped or interfered with.

### Task 1.1 reconciliation pass — 2026-12-25

- **HEAD before**: `7961a488dfd3bd7bf647c5e9315ffa19c5a544c1`. **HEAD after**: unchanged.
- **Working-tree counts before**: 340 total paths (168 untracked, 30 deleted, 142 modified).
- **Working-tree counts after**: 340 total paths (168 untracked, 30 deleted, 142 modified) — unchanged in category/count, since the one file touched (this report) was already untracked before this pass; only its contents changed.
- **Only file modified**: `docs/CREATOR_LEAGUE_V1_E2E_TESTING_ARCHITECTURE_AUDIT.md` (this report) — confirmed via `git status --short -- docs/CREATOR_LEAGUE_V1_E2E_TESTING_ARCHITECTURE_AUDIT.md`, the only line returned.
- **Confirmed**: no dependency install/uninstall, no lockfile change, no database created/migrated/reset/seeded/truncated, no evidence-storage file created/moved/deleted, no application server or background process started or stopped, no commit/push/stash/reset/clean/revert, no credential or secret value printed (only variable *names* were cited throughout, consistent with the original audit).
- All pre-existing working-tree changes from prior tasks remain exactly as they were — nothing outside this one report file was touched.
