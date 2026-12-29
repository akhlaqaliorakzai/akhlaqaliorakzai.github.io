# Creator League V1 — Comprehensive Automated E2E QA Execution Report

**Task:** QA Task 4 — Comprehensive Automated E2E QA Execution.
**Source test plan:** `docs/CREATOR_LEAGUE_V1_COMPREHENSIVE_MANUAL_E2E_TEST_PLAN.md` (192 cases).
**Companion documents:** `docs/CREATOR_LEAGUE_V1_QA_EXECUTION_MATRIX.md` (all 192 IDs, one row
each), `docs/CREATOR_LEAGUE_V1_QA_DEFECT_REGISTER.md` (currently empty — no confirmed defects).
**Execution date:** 2026-12-29. **Reconciliation date:** 2026-12-29 (documentation-only review —
see §0). **Branch:** `backup/pre-sync-full-state-2026-12-25`, HEAD
`d93589caf9a086adcb83afd4523c50ae99776a4f` (unchanged throughout both the original execution and
this reconciliation).

---

## 0. Reconciliation note (read this first)

This report was corrected after the original QA Task 4 execution pass, through a
documentation-only review that ran no tests and changed no application code, test code,
configuration, or environment file. Two corrections were made:

1. **Wording fix:** the original report's §2.4 could be read as implying the identical 188-test
   suite passed twice. It did not — the two consolidated runs had genuinely different scope (one
   ran before the last 2 of 10 new spec files existed), and §2.4 below now states this precisely.
2. **A new PARTIAL status was introduced**, and every case originally marked PASS was re-examined
   against its exact definition in the source test plan (not just against the executed test's own
   notes). Where a case's definition names several distinct sub-checks and only some were
   genuinely exercised, it is now PARTIAL. One case (REL-008) moved all the way to NOT TESTED,
   because none of the four specific empty states it names were actually checked — the evidence
   originally cited was for different, unrelated empty states.

The net effect: of the 133 cases originally reported as some form of PASS, **29 are now PARTIAL**
and **1 (REL-008) is now NOT TESTED**, leaving **103 as full PASS**. No case moved toward a more
favorable status, no additional test was run, and the **zero-confirmed-defects** headline result
is unchanged — every correction here is a *more precise reading of exactly what was already
executed*, not new evidence. This report, the execution matrix, and the defect register have all
been updated together so they agree with each other.

---

## 1. Executive summary

This task executed the 192-case manual test plan as far as safely and reliably possible using the
existing Playwright E2E infrastructure. 103 cases (53.6%) reached a genuine, fully-defined PASS,
each backed by a real, executed test — either one of the 144 tests that already existed in the
repository before this task (re-run fresh, not assumed from a past report) or one of 44 new
Playwright tests authored during this task specifically to close coverage gaps, reusing the
existing helpers/fixtures and never modifying any pre-existing test file. A further 29 cases
(15.1%) are **PARTIAL** — some, but not all, of the case's own defined steps or expected-result
clauses were genuinely exercised; each PARTIAL row in the execution matrix states precisely what
was and was not covered. 0 cases produced a confirmed FAIL. 3 cases were BLOCKED for structural
reasons (a deliberately test-relaxed rate limit, and two instances of "no safe way to force a real
render crash without modifying application source"). 1 case was NOT APPLICABLE (a pagination case
requiring more data than the environment deterministically guarantees). 56 cases remain NOT
TESTED — concentrated in exhaustive multi-form validation sweeps, inherently subjective
visual/accessibility judgment calls, and a handful of Medium/Low-priority flows (notifications,
submission version history, several dashboard/pagination checks) this session's available time
did not reach.

**The headline result is unchanged by the reconciliation: zero confirmed defects.** Two full,
independent consolidated runs of the combined Playwright suite — one of 184 tests (run before the
last 2 of this task's 10 new spec files existed) and one of 188 tests (the complete, final set) —
both completed with every test passing on its first attempt, 0 failures, 0 retries, no flakiness
observed; see §2.4 for exactly how these two runs relate to each other. One previously-documented
reliability gap (four Admin pages lacking a retry-able error pattern) was re-checked against
current source and found to be already resolved. One interesting-but-unconfirmed behavior (a
creator removed from a campaign can never be re-assigned to it) was found and is recorded as an
open question, not a defect, per this task's explicit instruction not to classify uncertain
behavior as confirmed.

**This is not the same claim as "the application has no defects."** It means that within the
scope genuinely, fully executed, nothing broke. The 56 NOT TESTED cases and the 29 PARTIAL cases'
unexecuted portions are listed precisely, with the reason each was not reached, in
`docs/CREATOR_LEAGUE_V1_QA_EXECUTION_MATRIX.md` — none of them should be read as implicitly
passing.

---

## 2. Environment and execution details

### 2.1 Preflight (completed before any test execution)
- Branch confirmed `backup/pre-sync-full-state-2026-12-25`, HEAD confirmed
  `d93589caf9a086adcb83afd4523c50ae99776a4f` — both exact matches to the task's stated expectation.
- Git status confirmed to show only the three expected pre-existing untracked documentation files
  before this task began.
- Both QA documents (`.md` and `.docx`) confirmed to exist.
- `playwright.config.ts` inspected: dedicated `chromium` project at 1440×900, `webServer` entries
  that explicitly set `reuseExistingServer: false` for both the backend and frontend, so this
  suite can never accidentally attach to the already-running normal dev stack.
- `backend/.env.e2e`'s `DATABASE_URL` confirmed, via safe string parsing that never printed any
  credential, to target `creator_league_e2e_test` on `localhost:5432` — distinct from the normal
  dev database (`creator_league_dev`, confirmed the same way for comparison).
- Backend/frontend E2E ports confirmed free (`:4100`/`:5174`); the *normal* dev backend (`:4000`)
  and frontend (`:5173`) were confirmed already running under separate PIDs and were never
  touched, stopped, or interacted with at any point in this task.
- `backend/e2e-setup/db-guard.ts` inspected: a fail-closed guard that refuses to seed or touch any
  database unless `NODE_ENV=test`, `DATABASE_URL` contains `creator_league_e2e_test`, and a
  dedicated `E2E_MARKER` env var is set — all three independently re-checked on the Playwright
  side too.
- `npx prisma migrate status` run (read-only) against `.env.e2e`: all 12 migrations confirmed
  applied, schema confirmed up to date — no migration was run or altered.
- Playwright 1.66.1 and a working Chromium install confirmed via a direct headless-launch smoke
  test before any suite run.
- The five E2E identities' **password values were never read, printed, or logged** anywhere in
  this task — only their variable *names* were confirmed present in `backend/.env.e2e` via
  `grep -oE '^[A-Za-z0-9_]+='`, consistent with `e2e/README.md`'s own documented safe-check
  pattern.

### 2.2 Existing E2E infrastructure (inspected before writing anything new)
All 23 pre-existing spec files under `e2e/tests/` were read in full before any new test was
authored, to build an accurate map of what was already genuinely covered (recorded in detail in
the execution matrix) rather than guessing or duplicating coverage. `e2e/helpers/api.ts`'s ~30
exported helper functions, `e2e/helpers/files.ts`'s synthetic file-buffer generators, and
`e2e/fixtures/{base,auth}.fixture.ts`'s role-scoped page fixtures were all reused by the new tests
written this session — no new test helper infrastructure was invented where an existing one
already did the job.

### 2.3 New test files authored this task
Ten new Playwright spec files, all newly created, none replacing or editing any pre-existing file:

| File | New tests | Primary IDs covered |
|---|---:|---|
| `e2e/tests/public/legacy-redirects-and-homepage-order.spec.ts` | 5 | PUB-001, PUB-016, PUB-017, PUB-018, REG-010 |
| `e2e/tests/public/inquiry-form-additional-cases.spec.ts` | 4 | PUB-021, PUB-024, PUB-027, PUB-028, REG-005 |
| `e2e/tests/security/session-and-disclosure.spec.ts` | 5 | SEC-007, SEC-008, SEC-012, SEC-013, SEC-014 |
| `e2e/tests/admin/campaign-review-and-participants.spec.ts` | 5 | ADM-012, ADM-014, ADM-016, ADM-017, ADM-018, ADM-020 |
| `e2e/tests/admin/directory-and-settings.spec.ts` | 8 | ADM-002, ADM-003, ADM-004, ADM-022, ADM-030, ADM-033, ADM-034, ADM-035 |
| `e2e/tests/brand/campaign-draft-ui.spec.ts` | 6 | BRD-008, BRD-009, BRD-010, BRD-011, BRD-012, BRD-013, BRD-015 |
| `e2e/tests/creator/discovery-and-detail.spec.ts` | 4 | CRE-006, CRE-008, CRE-012, CRE-014 |
| `e2e/tests/ui/theme-and-accessibility.spec.ts` | 3 | UI-011, UI-012, UI-013, REG-007, REG-008 |
| `e2e/tests/admin/invoice-void-and-direct-payment.spec.ts` | 2 | ADM-026, ADM-029 |
| `e2e/tests/reliability/admin-error-recovery.spec.ts` | 2 | REL-005, REL-006, REG-012 |
| **Total** | **44** | |

Every new test was run individually at least once during authoring (iterating on real failures —
see §8 for the ones that initially failed and why).

### 2.4 Full-suite execution — two runs of genuinely different scope
Two full runs of the combined suite (`npm run test:e2e`, headless, single worker,
`fullyParallel: false`, `retries: 1`) were performed during the original execution session. **They
are not two runs of the same, identical suite** — the first ran partway through test authoring,
before the last 2 of this task's 10 new spec files existed on disk; the second ran after all 10
new files were in place, and is the complete, authoritative set:

| Run | Scope | Tests | Passed | Failed | Retried | Duration |
|---|---|---:|---:|---:|---:|---:|
| Earlier run | 144 pre-existing + 8 of the 10 new spec files (`admin/invoice-void-and-direct-payment.spec.ts` and `reliability/admin-error-recovery.spec.ts` did not exist yet) | 184 | 184 | 0 | 0 | 4.0 min |
| Final run | 144 pre-existing + all 10 new spec files (complete) | 188 | 188 | 0 | 0 | 3.9 min |

The 4-test difference between the two runs (188 − 184) is exactly the 4 tests contained in the 2
spec files that did not yet exist at the time of the earlier run (2 tests in
`admin/invoice-void-and-direct-payment.spec.ts` + 2 tests in `reliability/admin-error-recovery.spec.ts`
— see the table in §2.3). The earlier, narrower-scope run is reported here only as supporting
evidence that the first 8 new files were independently stable before the remaining 2 were added;
**the 188-test final run is the authoritative, complete result**, and it is the one both the
Executive Summary and the execution matrix's pass counts are based on. Zero retries across both
runs confirms no flaky tests were observed at any point in this execution.

### 2.5 What was deliberately never done
- Application source code was never modified. Only `e2e/tests/*.spec.ts` (new files) were added.
- No existing automated test file was edited.
- No `npm install`/dependency change/`package.json` edit of any kind.
- No `.env*` file was modified.
- No Prisma migration was run, generated, or reset.
- No destructive cleanup command was run.
- No commit, push, merge, rebase, or deployment occurred.
- No real financial transaction, real external email, or paid external API call occurred — the
  E2E environment deliberately has no `GOOGLE_CLIENT_ID`/`YOUTUBE_API_KEY` configured, and every
  test respected that (confirmed explicitly for CRE-031/social-metrics).
- (This reconciliation pass, performed afterward, additionally ran no test at all — see §0.)

---

## 3. Total 192-case results

| Status | Count | % of 192 |
|---|---:|---:|
| PASS | 103 | 53.6% |
| FAIL | 0 | 0% |
| PARTIAL | 29 | 15.1% |
| BLOCKED | 3 | 1.6% |
| NOT APPLICABLE | 1 | 0.5% |
| NOT TESTED | 56 | 29.2% |
| **Total** | **192** | **100%** |

**What PARTIAL means here, precisely:** the case was genuinely executed, but its own plan
definition names multiple distinct steps, viewports, form fields, or expected-result clauses, and
only some of them were exercised. This is different from NOT TESTED (nothing in the case was
exercised) and different from PASS (everything the case defines was exercised and held). Every
PARTIAL row in the execution matrix states exactly which part was covered and which part was not.

## 4. Category-wise results

| Category | Total | PASS | FAIL | PARTIAL | BLOCKED | N/A | NOT TESTED |
|---|---:|---:|---:|---:|---:|---:|---:|
| Public Website (PUB) | 32 | 12 | 0 | 2 | 2 | 0 | 16 |
| Creator Portal (CRE) | 36 | 14 | 0 | 8 | 0 | 1 | 13 |
| Brand Portal (BRD) | 29 | 19 | 0 | 3 | 0 | 0 | 7 |
| Admin Portal (ADM) | 37 | 25 | 0 | 7 | 0 | 0 | 5 |
| Cross-Portal Workflows (XPT) | 7 | 6 | 0 | 1 | 0 | 0 | 0 |
| Security (SEC) | 14 | 14 | 0 | 0 | 0 | 0 | 0 |
| Reliability (REL) | 11 | 0 | 0 | 3 | 0 | 0 | 8 |
| UI/Responsive (UI) | 14 | 3 | 0 | 4 | 0 | 0 | 7 |
| Regression (REG) | 12 | 10 | 0 | 2 | 1 | 0 | 0 |
| **Total** | **192** | **103** | **0** | **29** | **3** | **1** | **56** |

The full per-ID breakdown with evidence references lives in
`docs/CREATOR_LEAGUE_V1_QA_EXECUTION_MATRIX.md`.

**Reading this table honestly:** Security (14/14 full PASS) is the one category fully resolved
with no caveats. Cross-Portal Workflows (6/7 full PASS, 1 PARTIAL) and Regression (10/12 full
PASS, 2 PARTIAL, 1 BLOCKED) are close behind. Reliability (0/11 full PASS — 3 PARTIAL, 8 NOT
TESTED) is the weakest category on reconciliation: every one of its cases that was touched at all
turned out to only partially satisfy its own definition (most of REL's cases are written as
checklists across several forms, pages, or dialogs, and this session typically exercised a
meaningful subset rather than the complete list). UI (3/14 full PASS, 4 PARTIAL, 7 NOT TESTED) has
a similar pattern, concentrated in the viewport-matrix cases (UI-001/002/003/006), each of which
names more viewports or UI elements than this session's reuse of the existing 4-viewport automated
suite actually covered.

---

## 5. Cross-portal workflow results

6 of 7 cross-portal workflows are full **PASS**; 1 (XPT-004) is **PARTIAL**. All 7 are backed by
genuine execution through a combination of authenticated API calls and real browser interaction:

- **XPT-001** (Public inquiry → Admin review): PASS. Full chain confirmed, including the real
  Admin search UI.
- **XPT-002** (Admin invitation → Brand account creation): PASS. The exact sequence — create, real
  browser accept, re-login with the chosen password, Admin sees Accepted — fully confirmed.
- **XPT-003** (Brand draft → Admin approval → activation): PASS. Confirmed at both the API level
  (existing suite) and, newly this session, through the real Brand form end to end, including the
  pre-approval activation block (Critical — this is also REG-001).
- **XPT-004** (Creator application → Admin acceptance → participation): **PARTIAL**. The core
  state-machine chain was confirmed through a real browser Apply dialog, including both negative
  scenarios (rejection, duplicate-application block) and the participant-limit enforcement (also
  REG-002). However, this workflow's own step 3 explicitly requires confirming "an in-app
  notification appeared" — that specific clause was never checked (the underlying feature, CRE-030,
  is itself NOT TESTED).
- **XPT-005** (Creator submission → Admin review → Brand approval): PASS. Both the
  no-brand-approval and brand-approval-required paths confirmed, including a real Brand Approve
  click.
- **XPT-006** (Brand payment evidence → Admin verification/rejection): PASS. Confirmed through a
  real file upload and real confirmation dialogs (also REG-003).
- **XPT-007** (Admin creator payment → Creator earnings): PASS. Confirmed through the real
  Earnings page showing the exact recorded amount.

No cross-portal workflow produced a failure, a BLOCKED result, or a NOT TESTED result.

---

## 6. Security findings

All 14 security cases (SEC-001 through SEC-014) are full **PASS** — this category was unaffected
by the reconciliation. As the test plan itself requires: **this is scoped application-security
regression testing, not a penetration test.** Notable confirmations:

- Every authentication boundary (anonymous → `/login`, wrong-role → `/app/unauthorized`) holds at
  both the frontend-route and backend-API level independently (SEC-001, SEC-002, SEC-005).
- Tenant isolation holds in both directions for every record type checked — Creator-to-Creator
  (profile, application, participation, submission, payment, wallet) and Brand-to-Brand
  (campaign, invoice, payment-evidence file, including the id-substitution variant) — confirmed by
  the existing isolation suites, re-run fresh this session.
- **New this session:** logout genuinely destroys the server-side session, not just a client-side
  flag — confirmed by driving the real "Log out" menu click, then confirming the same browser
  context's cookies are rejected 401 by a protected API immediately afterward (SEC-007).
- **New this session:** an *already-open* session is rejected on its very next request the moment
  Admin deactivates that account — not just on a fresh login attempt — confirmed by deactivating
  Creator B mid-session from a separate Admin context and immediately re-probing the open session
  (SEC-008). This is the concrete, demonstrated benefit of this application's server-side-session
  (not JWT) architecture.
- **New this session:** an invitation's raw token never appears in page `<title>` or any meta tag
  (SEC-012); free-text user input (a public inquiry's "details" field, containing a literal
  `<script>` tag) renders as inert text in the Admin UI rather than executing, confirmed by probing
  for a `window`-level side effect that never fired (SEC-013); a second, independent endpoint was
  confirmed to leak no internal stack/SQL detail on an invalid input (SEC-014).
- CSRF protection (a missing `X-CSRF-Token` header on a state-changing request) was re-confirmed
  rejected 403 by the existing suite (SEC-009).
- Payment-evidence files are confirmed unreachable via any guessed static path and unreachable
  cross-tenant even with the exact submission id (SEC-010); Admin's intentionally broader
  cross-brand evidence access, versus a Brand's strictly self-scoped access, was confirmed as the
  one legitimate asymmetry, not a loophole (SEC-011).

No security case produced a FAIL, and none required any destructive or out-of-scope action to
verify — every check used either a real browser interaction or a real authenticated API request
within the isolated E2E environment.

---

## 7. Responsive/UI findings

On reconciliation, only 3 of 14 UI cases are full PASS; 4 are PARTIAL; 7 remain NOT TESTED.
Specifics:

- **Theme (UI-013):** PASS. Dark-by-default on a fresh visit, toggle, and `localStorage`
  persistence across reload all confirmed through a real browser round-trip.
- **Password visibility (UI-011, REG-008):** PASS. The show/hide toggle on the Login form
  confirmed to work correctly and, critically, independently — toggling one field never affects a
  second password field on the same page.
- **Reduced motion (UI-012, REG-007):** PASS. Under Playwright's `reducedMotion: "reduce"` context
  option (the programmatic equivalent of the `prefers-reduced-motion: reduce` media query), a
  loading-spinner's CSS animation was confirmed via `getComputedStyle().animationPlayState` to
  keep running, not pause — correctly distinguishing "decorative" from "conveys real state," per
  the application's own documented design intent.
- **Responsive layout (UI-001, UI-002, UI-003, UI-006): all four are PARTIAL, not PASS.** Each of
  these cases' own title and steps explicitly call for checking "any/every viewport in the matrix"
  (UI-001/002) or two specific named viewports and UI elements (UI-003) or specific named
  interactions (UI-006's scroll-lock and touch-target checks). What was actually exercised was
  only the 4 viewports the pre-existing automated suite already covers (375×812, 390×844,
  768×1024, 1280×800) via basic open/close interaction — the other 5 matrix viewports (320×720,
  640×800, 1024×768, 1150×800, 1440×900), the Apply-dialog-at-a-narrow-viewport check, the mobile
  nav's background-scroll-lock, and the touch-target-size tap-test were none of them exercised.
  These require either new Playwright viewport-emulation tests (straightforward to add, following
  the existing `responsive.spec.ts` pattern exactly) or genuine human visual inspection.
- **Not reached (UI-004, UI-005, UI-007, UI-008, UI-009, UI-010, UI-014):** table/card reflow at
  narrow widths, modal positioning at mid-range widths, long-text wrapping, loading/error layouts
  at the narrowest width, full keyboard-only form navigation, and two genuinely subjective visual
  judgment calls (focus-ring visibility, status-badge color contrast) — none of these were
  attempted. The two subjective ones in particular are, as the test plan itself anticipated,
  poor candidates for an automated pass/fail assertion; a human visual pass is the right tool for
  those two specifically, not a gap in this session's effort.

**No UI defect was found or confirmed.** The low completion percentage in this category reflects
genuinely unreached or partially-reached scope, not failures.

---

## 8. Flaky tests

**None observed.** Across both consolidated runs described in §2.4 (184 and 188 tests
respectively), with Playwright's own `retries: 1` configuration active the whole time, zero tests
required a retry to pass. Every test that initially failed *during authoring* (listed below)
failed because of a bug in the newly-written test code itself, not because of non-deterministic
application behavior — each was fixed once, then passed reliably on every subsequent run,
including both full consolidated runs. For full transparency, the issues found and fixed during
authoring were:

1. An email-format test incorrectly expected a custom DOM error message, when the field's native
   `type="email"` HTML5 constraint validation (a browser-level tooltip, not a text node) blocks
   submission first — fixed to assert `validity.valid` instead.
2. A participant-removal test incorrectly expected the participants list to shrink to zero after
   removal, when the application deliberately soft-deletes (`status: REMOVED`, row preserved) —
   fixed to assert the correct persisted status.
3. The same test then attempted to re-assign the *same* creator just removed, which a real
   database uniqueness constraint permanently blocks (see the Defect Register's "Finding 1") —
   fixed to use a different creator for that half of the test.
4. A deliverable-creation test used the wrong button name for the actual form submit control
   ("Add deliverable" is a toggle; the real submit button is "Save deliverable") — fixed.
5. A Select-component locator relied on an accessible name that isn't reliably computed from a
   placeholder `<span>` — fixed to scope by role within the correct tab panel instead.
6. A bank-instructions test used an invalid, non-ISO-4217 currency code, correctly rejected by the
   backend's real validation — fixed to use a real currency code (confirmed safe to reuse, since
   the save operation is a real per-currency upsert, not a create-only insert).
7. A change-password test's button-name assumption was wrong ("Update password", not "Change
   password") — fixed.
8. A logout test initially drove the backend logout endpoint directly via a raw `fetch`, which
   CSRF protection correctly rejected — fixed to drive the real UI's account-menu click instead,
   which is also the more faithful test of the real user flow.

None of these eight issues reflect an application defect — all eight are corrected test-authoring
mistakes, each confirmed against the actual application source/behavior before being fixed. (This
section is unaffected by the reconciliation — it concerns test *stability*, not test *scope*
completeness, which is addressed in §§3-4 and 11 instead.)

---

## 9. Environment limitations

- **Rate limiting (PUB-026):** the E2E environment runs with `NODE_ENV=test`, under which
  `backend/src/middleware/rate-limit.ts` deliberately raises the campaign-inquiry rate limit from
  the production value of 5-per-15-minutes to 1000 — confirmed directly in source. The production
  limit is genuinely not exercisable in this environment without standing up a separate,
  non-test-mode configuration, which was outside this task's authorized scope.
- **Forcing a real render crash (PUB-031, REG-011):** no safe, application-code-unmodified way
  exists to trigger `ErrorBoundary`'s fallback UI in the running browser app. The only crash
  trigger in the codebase (`error-boundary.test.tsx`'s "Bomb" component) is a Vitest-only unit-test
  fixture, never shipped or reachable in the real application. Forcing this would require
  temporarily modifying application source — explicitly forbidden by this task's safety rules.
- **Admin password-change success path (ADM-035, PARTIAL):** `changePassword()`
  (`backend/src/modules/auth/auth.service.ts:119`) deletes every *other* session for that user on
  a successful change. Executing the successful-change half of this test against the shared,
  suite-wide Admin identity would have destroyed the pre-captured `e2e/.auth/admin.json`
  storageState that dozens of other tests across this entire suite depend on, breaking the rest of
  the run. Only the wrong-current-password rejection (genuinely zero state mutation) was executed;
  the successful-change path is explicitly deferred, not silently skipped.
- **True concurrency (REG-002):** a human-driven Playwright/HTTP test cannot reliably reproduce two
  requests landing at the database at the exact same instant — this is the test plan's own stated
  position for this specific case, not a limitation introduced by this execution. On
  reconciliation, REG-002 is confirmed as a genuine full PASS, not merely a caveated one: the
  case's own "Manual verification" instruction explicitly scopes its defined coverage to the
  *visible, sequential* enforcement check (ADM-015), which was fully executed, and explicitly
  states the true concurrency race is a separate, already-existing backend test's job rather than
  part of this case's own definition. `backend/tests/participant-limit-concurrency.test.ts` (cited
  by the plan as that separate evidence) was not re-run this session, but re-running it was never
  something this case actually asked a tester to do.
- **No Python/browser-rendering tooling was needed or used in this task** — unlike the prior DOCX
  task, this execution used only the existing, already-installed Playwright + Chromium toolchain,
  so no new dependency installation was required at any point.

---

## 10. Evidence references

- **Full per-ID matrix with file/test references:** `docs/CREATOR_LEAGUE_V1_QA_EXECUTION_MATRIX.md`.
- **New spec files (this task), all under `e2e/tests/`:**
  `public/legacy-redirects-and-homepage-order.spec.ts`,
  `public/inquiry-form-additional-cases.spec.ts`,
  `security/session-and-disclosure.spec.ts`,
  `admin/campaign-review-and-participants.spec.ts`,
  `admin/directory-and-settings.spec.ts`,
  `admin/invoice-void-and-direct-payment.spec.ts`,
  `brand/campaign-draft-ui.spec.ts`,
  `creator/discovery-and-detail.spec.ts`,
  `ui/theme-and-accessibility.spec.ts`,
  `reliability/admin-error-recovery.spec.ts`.
- **Pre-existing spec files re-run as evidence (unmodified):** all 23 files under
  `e2e/tests/{public,auth,portals,workflows,isolation,security,responsive,admin,brand,creator}/`.
- **Playwright HTML report:** generated at `playwright-report/` by the final consolidated run
  (`npm run test:e2e:report` opens it); **traces/screenshots/videos**, where any test needed a
  retry during authoring, are under `test-results/` (per-test subfolders, named by spec file and
  test title) — none remain from the final, all-passing runs, since Playwright only captures these
  artifacts on failure/retry by this project's own config (`trace: "on-first-retry"`,
  `screenshot: "only-on-failure"`).
- **Database/evidence isolation:** confirmed throughout via the pre-existing `db-guard.ts` and
  `e2e/helpers/database-safety.ts` fail-closed checks; no manual inspection of raw table contents
  was performed or needed.

---

## 11. Recommendations and next steps

1. **Treat both the 56 NOT TESTED cases and the unexecuted portion of each of the 29 PARTIAL
   cases as the next session's starting point**, not as implicitly safe. Priority order, by what's
   missing and why:
   - **High-value, straightforward to add** (reuse existing helper patterns directly): CRE-001/
     002/003 (Join page registration form), BRD-007 (Brand profile edit), ADM-006 (Create
     Invitation dialog UI), BRD-017/019 (Brand submission-review Reject/Request-changes + the
     unforwarded-note text), CRE-016/017/018/019 (the real deliverable-submission form and its
     resubmission/version-history), ADM-013/021/032 (lifecycle-transition dialogs, submission
     version history, referral revoke).
   - **PARTIAL cases needing only their missing half added** (the covered half already has a
     working test to extend, not a new one to write from scratch): ADM-025 (itemized line items),
     ADM-031 (drive the real Payouts form through to PAID instead of the API, and through the
     browser), ADM-003/004 (platform/verification filters, the "View payment history"/"View
     wallets" deep-links), ADM-018 (the deliverable-edit step), BRD-009 (the two untested
     validation rules), BRD-016 (the two specific text assertions), CRE-005/006/008/013/021/022/
     025/029 (each has one or more specific, named sub-checks left — see the execution matrix for
     the exact list per ID), REL-005/006 (extend to a genuine third portal and the remaining two
     Admin pages respectively), REL-010 (the 2 remaining named dialogs), REL-008 (redo against the
     4 actually-named empty states, not substitute ones), UI-001/002/003/006 (the 5 additional
     matrix viewports and the scroll-lock/touch-target checks), PUB-012/014 (the cross-route
     navigation and the nav-item/Escape/backdrop/scroll-lock interactions), XPT-004 (once CRE-030's
     notification feature itself is tested, re-verify this workflow's own step 3 against it).
   - **Needs new viewport-emulation tests**, following the existing `responsive.spec.ts` pattern:
     the 5 additional UI-matrix viewports (UI-004/005/007/008, and the PARTIAL cases' missing
     viewports above).
   - **Needs genuine human visual judgment, not more automation**: UI-009 (full keyboard-only
     walkthrough — doable but valuable mainly with a human watching), UI-010 (focus-ring
     visibility), UI-014 (status-badge contrast spot-check).
   - **Needs a product decision before it can even be tested**: the participant-reassignment
     finding (Defect Register, Finding 1 — also affecting ADM-016's own written expected result,
     see that row's note in the execution matrix) should be raised with the client/team first —
     testing "is this the right behavior" isn't meaningful until someone confirms what the right
     behavior is supposed to be.
2. **Re-run the full 188-test suite before any further manual testing session**, to keep the
   "current, re-verified" baseline current rather than relying on this report's snapshot as time
   passes and the codebase potentially changes.
3. **A human testing pass is still required** for anything this report marks NOT TESTED due to
   subjective visual judgment (UI-010, UI-014) or genuine UX-feel checks (keyboard navigation
   flow, UI-009) — these are not gaps in this session's rigor, they are the correct division of
   labor between automated and manual QA, exactly as the original test plan anticipated.
4. **Do not treat the DOCX test plan as updated by this execution or this reconciliation.** Per
   this task's explicit instruction, the DOCX was not touched; the Markdown execution matrix and
   this report are the authoritative results for this round. A refreshed DOCX reflecting these
   results should be a separate, later, explicitly-authorized task.
