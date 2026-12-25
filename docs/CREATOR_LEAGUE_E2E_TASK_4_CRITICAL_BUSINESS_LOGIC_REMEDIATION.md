# E2E Task 4 — Critical Business-Logic Remediation and Regression Verification

**Status:** Implementation complete. Both confirmed defects fixed, regression-tested, and verified against the full backend and Playwright suites. No commits, pushes, or deployments occurred.

---

## 1. Initial Git HEAD and working-tree status

- **HEAD (before and after):** `7961a488dfd3bd7bf647c5e9315ffa19c5a544c1` — unchanged throughout this task.
- **Before:** 349 total changed paths (172 untracked / 30 deleted / 147 modified).
- **After:** 350 total changed paths (173 untracked / 30 deleted / 147 modified).
- The single delta is one genuinely new file (`backend/tests/participant-limit-concurrency.test.ts`). Every other file this task touched (`campaigns.service.ts`, `applications.service.ts`, `tests/helpers.ts`, `tests/campaigns-brand-review.test.ts`, `e2e/tests/workflows/xpt-003...spec.ts`, `e2e/tests/workflows/xpt-004...spec.ts`) was already dirty (modified or untracked) from earlier work in this long session — this task added more diff to already-dirty files, which doesn't change their status-category count.

---

## 2. Root cause of each defect

### Defect A — campaign activation did not check review status

**File/function:** `changeCampaignStatus()` in `backend/src/modules/campaigns/campaigns.service.ts:102-127`.

**Root cause:** The function validated only the `CampaignStatus` state machine (`isValidCampaignTransition()`, `campaign-lifecycle.ts`) before writing `status: nextStatus`. It never read `reviewStatus` at all. Since `DRAFT → ACTIVE` is always a valid `CampaignStatus` transition, and a brand-authored campaign is always created with both `status: DRAFT` and `reviewStatus: DRAFT`, Admin could call `POST /:id/status { status: "ACTIVE" }` on a campaign whose review was `DRAFT` (never submitted), `PENDING_REVIEW`, `CHANGES_REQUESTED`, or even `REJECTED` — and it would succeed every time, regardless of review outcome.

### Defect B — participant-limit check was not concurrency-safe

**File/function:** `decideApplication()` in `backend/src/modules/campaigns/applications.service.ts:71-150` (pre-fix).

**Root cause:** The participant-count check (`prisma.campaignParticipant.count({ where: { campaignId, status: "ACTIVE" } })`) ran **before** `prisma.$transaction(...)` started, as a plain, unlocked `SELECT`. Under PostgreSQL's default READ COMMITTED isolation, two concurrent requests deciding two *different* pending applications on the same campaign could both execute this count query before either committed its participant-creating transaction — both would see the same (pre-acceptance) count, both would pass the `activeCount >= participantLimit` check, and both would then proceed to create a `CampaignParticipant` row, together exceeding the configured limit. The existing `updateMany({ where: { status: "PENDING" } })` guard correctly prevented the same application from being decided twice, but it protected only that one row — never the aggregate count across different applications.

---

## 3. Implementation details and reasoning

### Defect A fix

```ts
if (nextStatus === "ACTIVE" && current.reviewStatus !== null && current.reviewStatus !== "APPROVED") {
  throw new HttpError(409, "This campaign's review has not been approved, so it cannot be activated.");
}
```

Inserted immediately after the existing `isValidCampaignTransition` check, before the `prisma.campaign.update(...)` call. Reasoning:
- `current.reviewStatus !== null` scopes the check to brand-authored campaigns only — admin-created campaigns (`reviewStatus: null`, never part of the Phase 3 brand-review workflow) are completely unaffected, preserving their existing, unrestricted activation behavior exactly.
- Gating only on `nextStatus === "ACTIVE"` means every other transition (`PAUSED`, `COMPLETED`, `ARCHIVED`) is untouched — the fix narrowly targets the one transition the defect was actually about, per the task's explicit scope.
- Uses the same `HttpError(409, ...)` pattern already established one line above for invalid state transitions — the "established, appropriate client-error response," not a new error shape.
- Never writes to `reviewStatus` — the campaign's actual status and review status are both left completely unchanged when activation is rejected (verified by a dedicated regression test, §4).
- No automatic approval was introduced anywhere; the only way to reach `reviewStatus: APPROVED` remains the existing `adminReviewCampaign()` → `POST /:id/review { action: "APPROVE" }` path.

### Defect B fix

```ts
const updated = await prisma.$transaction(async (tx) => {
  if (decision === "ACCEPTED" && application.campaign.participantLimit !== null) {
    await tx.$queryRaw`SELECT id FROM "Campaign" WHERE id = ${application.campaignId} FOR UPDATE`;
    const activeCount = await tx.campaignParticipant.count({ where: { campaignId: application.campaignId, status: "ACTIVE" } });
    if (activeCount >= application.campaign.participantLimit) {
      throw new HttpError(409, "This campaign has reached its participant limit.");
    }
  }
  // ...existing updateMany + participant-create logic, unchanged, inside the same transaction
});
```

The participant-limit check (lock → count → compare) now runs **inside** `prisma.$transaction`, immediately before the existing `updateMany`/`create` logic — all three operations (lock, count, decide-and-create) are one atomic unit.

**Why this specifically prevents the race under PostgreSQL** (§4 of the task brief asks for this explanation explicitly): `SELECT ... FOR UPDATE` acquires an exclusive row-level lock on the targeted `Campaign` row for the duration of the transaction. If two transactions both attempt `SELECT ... FOR UPDATE` on the *same* row concurrently, PostgreSQL's lock manager forces the second transaction's statement to **block** until the first transaction either commits or rolls back and releases the lock — this is true regardless of isolation level (it is how row locks work at the storage-engine level, not an isolation-level-dependent behavior). Only after the first transaction commits (making its new `CampaignParticipant` row durably visible) does the second transaction's `SELECT ... FOR UPDATE` acquire the lock and proceed — at which point its subsequent `COUNT` query sees the first transaction's insert and correctly evaluates against the now-current count. This converts what was a classic "check-then-act" TOCTOU race into a serialized sequence, without needing `SERIALIZABLE` isolation or application-level retry logic.

- **Scoped correctly:** the lock targets exactly the one row (`WHERE id = ${application.campaignId}`) both competing transactions need — a different campaign's concurrent decisions acquire a lock on a *different* row and never wait on each other (verified by a dedicated regression test, §5).
- **Only acquired when relevant:** the lock/count block is skipped entirely when `decision !== "ACCEPTED"` or `participantLimit === null` — rejections and unlimited-participant campaigns incur no extra locking or serialization cost.
- **No schema change required** — this is a row lock acquired at query time via `$queryRaw`, not a new column, index, or constraint. The existing `@@unique` and FK constraints are untouched.
- **Existing duplicate-decision protection is fully intact** — the `updateMany({ where: { id: applicationId, status: "PENDING" } })` guard still runs, now simply nested one level deeper inside the same transaction, after the new lock/count block.

---

## 4. Files created, modified, or deleted

**Modified:**
- `backend/src/modules/campaigns/campaigns.service.ts` — Defect A fix (6 lines added to `changeCampaignStatus`).
- `backend/src/modules/campaigns/applications.service.ts` — Defect B fix (moved and locked the participant-limit check inside the transaction).
- `backend/tests/helpers.ts` — added an optional `participantLimit` override to `createActiveCampaignDirectly()` (additive, no existing caller's behavior changed).
- `backend/tests/campaigns-brand-review.test.ts` — promoted `createPendingCampaign()` to module scope (so both the existing and new `describe` blocks can use it) and added a new `describe("campaign activation respects review status (E2E Task 4, Defect A)")` block (7 tests).
- `e2e/tests/workflows/xpt-003-campaign-review-activation.spec.ts` — updated the Task 3 "confirmed gap" regression block to assert the now-fixed behavior, and added two new `describe` blocks (rejected-review block; admin-created-campaign block).
- `e2e/tests/workflows/xpt-004-application-to-participation.spec.ts` — added a new `describe("Defect B: participant limit enforced end-to-end...")` block (2 tests).

**Created:**
- `backend/tests/participant-limit-concurrency.test.ts` — the genuine concurrency regression suite (5 tests).
- `docs/CREATOR_LEAGUE_E2E_TASK_4_CRITICAL_BUSINESS_LOGIC_REMEDIATION.md` (this report).

**Deleted:** none. **No migration files were touched.** No frontend (`src/`) files were touched — both defects and their fixes are entirely backend business-logic.

---

## 5. Backend tests added and results

### Defect A — `backend/tests/campaigns-brand-review.test.ts`, new `describe` block (7 tests)

| Test | Result |
|---|---|
| Brand-created campaign with PENDING_REVIEW cannot be activated | pass |
| Brand-created campaign with REJECTED review cannot be activated | pass |
| Brand-created campaign with CHANGES_REQUESTED review cannot be activated | pass |
| Brand-created campaign with APPROVED review CAN be activated | pass |
| Admin-created campaign (reviewStatus: null) retains unrestricted activation | pass |
| Invalid CampaignStatus transition still rejected independently | pass |
| Failed activation leaves status and reviewStatus completely unchanged | pass |

### Defect B — `backend/tests/participant-limit-concurrency.test.ts` (5 tests, genuine concurrency)

| Test | Result |
|---|---|
| Two genuinely concurrent acceptances (via `Promise.all`, not sequential awaits) for a 1-slot campaign: exactly one succeeds (200/ACCEPTED), the other is rejected (409, "participant limit"), final `ACTIVE` participant count is exactly 1, the loser's application remains `PENDING`, the winner's application/participant are consistent | pass |
| Acceptance below the limit still works | pass |
| Acceptance rejected once the limit is already reached (sequential) | pass |
| Duplicate decisions for the same application remain safe with a limit in play | pass |
| Applications on different campaigns never block or interfere with each other | pass |

**Stability check:** the concurrency test file was run **5 times in isolation** — 5/5 passing every time, confirming the fix is deterministic, not a fluke of timing.

### Full backend suite

```
Test Files  29 passed (29)
     Tests  493 passed (493)
```

Run via the established `npm test` (`dotenv -e .env.test -- vitest run`), against `creator_league_test` only, using the repository's own existing reset mechanism (`beforeAll`/`afterEach` full-table reset, guarded on `NODE_ENV=test` and `DATABASE_URL` containing `"test"` — unchanged, not touched by this task). No new failures, no pre-existing tests broken.

`npm run typecheck`: clean. `npm run lint`: clean (0 errors). `npm run build`: clean. `npx prisma validate`: *"The schema at prisma\schema.prisma is valid."*

---

## 6. Playwright tests added and results

### Defect A — `e2e/tests/workflows/xpt-003-campaign-review-activation.spec.ts`

- Updated the existing "confirmed gap" block: now asserts activation is **rejected (409)** for a never-submitted DRAFT-review campaign (previously asserted the old, buggy 200/ACTIVE outcome).
- Added: rejected-review Brand campaign cannot be activated (409).
- Added: Admin-created campaign (reviewStatus: null) can still be activated via the real `/:id/status` endpoint (200) — confirms the fix doesn't regress the unrestricted Admin path.
- All exercised via real authenticated Admin/Brand API sessions (`e2e/helpers/api.ts`), against the real E2E backend and database.

### Defect B — `e2e/tests/workflows/xpt-004-application-to-participation.spec.ts`

- Added a non-racing, real-stack confirmation: a 1-slot campaign, two independent applications, first acceptance succeeds, second is rejected (409) with the final participant count verified at exactly 1 via a live API call.
- **Coverage split, explained as requested:** this Playwright test deliberately does **not** attempt to reproduce the exact concurrent race. A genuine race reproduction needs two requests to overlap at the precise moment they reach the database transaction; Playwright driving real HTTP round-trips (even against the local E2E backend) has enough latency variance that such a test would be meaningfully less deterministic than a direct backend integration test. The **authoritative, repeatedly-verified concurrency proof** is `backend/tests/participant-limit-concurrency.test.ts` (§5) — it fires two genuinely concurrent Supertest requests via `Promise.all` directly against the Express app with no network hop at all, and asserts the final Prisma-queried database state. The Playwright test's job is narrower and complementary: proving the *same business rule* is reachable and enforced through the real, authenticated, end-to-end stack — not re-deriving the race.

### Full Playwright suite

```
117 passed (117)
```

Run twice consecutively — 117/117 both times (113 pre-existing from E2E Tasks 2–3, plus 4 new: 2 in `xpt-003`, 2 in `xpt-004`; one existing test's assertion was corrected to match the fixed behavior, not counted as "new"). All previously-passing tests remain passing. No retries were needed in either run (reported totals are first-attempt passes, not retry-inflated counts).

---

## 7. Full regression results — summary table

| Suite | Result |
|---|---|
| Backend full suite (`npm test`, established test DB) | 29 files / 493 tests passed |
| Backend typecheck / lint / build | clean |
| Prisma schema validation | valid |
| New concurrency test, run 5× in isolation | 5/5 pass every run |
| Playwright full E2E suite, run 1 | 117/117 pass |
| Playwright full E2E suite, run 2 | 117/117 pass |
| Frontend (`src/`) | **not re-run** — no frontend file was touched by either fix; nothing to regress |

---

## 8. Remaining limitations or uncovered cases

- This task fixed exactly the two named defects. It did **not** address any other item explicitly listed as out of scope (invitation lifecycle, confirmation dialogs, social metrics/referrals/wallets, responsive work, deployment, payment-evidence storage changes, auth redesign, new features, broad refactoring).
- The Defect A fix only gates the **activation transition** (`nextStatus === "ACTIVE"`). It does not re-validate review status on every other `CampaignStatus` transition (e.g. `PAUSED → ACTIVE` for a brand campaign is also gated, since that's still `nextStatus === "ACTIVE"` — confirmed by the fix's condition — but this was not separately itemized as its own regression test in this batch; the logic is identical regardless of the *from* status).
- The Defect B fix protects the `participantLimit` invariant specifically. It does not add any new locking around other campaign-level aggregates (e.g. total applications, submission counts) that weren't part of this defect's scope.
- No load/stress testing was performed — the concurrency test proves correctness under two overlapping requests, not behavior under high concurrent volume.

---

## 9. Database and environment safety verification

- `creator_league_dev` migration status: **unchanged** — still reports the same one pending migration (`20261224000000_add_campaign_inquiries`) both before and after this task.
- `creator_league_test` migration status: **unchanged** — still "up to date," 12/12 migrations, before and after.
- The backend test suite ran only against `creator_league_test`, via its own established, pre-existing reset mechanism — no reset/truncate command was run manually, and no database was reset via `prisma migrate reset` at any point.
- `creator_league_e2e_test` remained the target for all Playwright runs; no evidence files were created in this task (neither defect touches file upload), so the isolated evidence-storage directory was unaffected.
- No temporary test server was left running: Playwright's own `webServer` entries (E2E backend `:4100`, frontend `:5174`) are torn down automatically at the end of each run, confirmed by `reuseExistingServer: false` in `playwright.config.ts` (unchanged from E2E Task 2).
- Pre-existing development processes were not started or stopped by this task. Note: port 4000's backend process PID differed between an earlier check in this session and this task's final check (6888 → 11876) — this task never issued any command targeting port 4000 or the dev backend process; the change reflects something external to this task's actions (most plausibly the user restarting their own dev server at some point), not an action taken here.

---

## 10. Final Git HEAD and working-tree status

- **Final HEAD:** `7961a488dfd3bd7bf647c5e9315ffa19c5a544c1` — identical to the initial HEAD recorded in §1.
- **Final working-tree status:** 350 total changed paths (173 untracked / 30 deleted / 147 modified) — a net change of exactly +1 untracked path (the new concurrency test file) from the recorded baseline, with every other touched file already counted in the pre-existing dirty set.

---

## 11. Explicit confirmation

- **No commit, push, or deployment occurred** at any point in this task.
- **No destructive Git operation** (`reset`, `clean`, `checkout -- `, `restore`, `stash`) was run.
- **No unauthorized database change occurred**: `creator_league_dev` was never written to; `creator_league_test` was only touched through the repository's own established, pre-existing test-reset mechanism, exactly as the task's safety rules require; `creator_league_e2e_test` was the only database written to outside that established mechanism, consistent with its designated purpose across all prior E2E tasks.
- **No secret, password, session cookie, environment value, or authentication storage-state content was printed** in any terminal output or in this report.
- Both confirmed defects (campaign activation bypassing review approval; participant-limit race under concurrent acceptance) are now fixed, regression-tested at both the backend-integration and Playwright-E2E layers, and verified stable under repeated execution. This task does not claim the platform is production-ready — it confirms these two specific defects are resolved and that the surrounding, previously-verified workflows remain intact.
