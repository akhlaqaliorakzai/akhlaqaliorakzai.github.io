# Creator League V1 — E2E Task 5: Remaining Portal Workflows and Browser-Level Coverage

## 1. Scope and starting/ending state

**Starting HEAD:** `7961a488dfd3bd7bf647c5e9315ffa19c5a544c1` (unchanged throughout this
task — no commits were made, per the task's safety constraints).

**Starting working-tree status** (per the Task 4.1 reconciliation report carried into this
task): 352 total changed paths (175 untracked, 30 deleted, 147 modified).

**Ending working-tree status:** 424 total changed paths — 246 untracked, 30 deleted, 148
modified. All deltas are accounted for below (§15). No destructive git operations were run; no
files were staged or committed; no files outside this task's authorized scope were deleted.

This task built on the existing 117-test Playwright suite (Tasks 2–4) and added **26 new tests
across 6 new spec files**, bringing the suite to **143 tests in 23 files**. It focused
exclusively on workflows the task brief identified as under-covered: the brand invitation
lifecycle, admin destructive-action confirmation dialogs, creator social metrics/analytics,
creator referrals, creator wallets, and browser-level (not just API-level) verification of the
seven cross-portal journeys from Task 3.

## 2. Workflows investigated against actual source (not assumed)

Before writing any test, the following were read directly:

- `backend/src/modules/admin/invitations.service.ts` — real invitation TTL, revoke/accept logic.
- `backend/src/modules/auth/auth.routes.ts` — exact routes, response shapes, and the
  `regenerateSession()` call on accept/register/login (load-bearing for test design — see §11).
- `backend/src/modules/admin/admin.routes.ts` — exact admin route surface and response shapes.
- `backend/src/modules/creators/creators.routes.ts` — the full creator-facing route surface
  (profile, social accounts/metrics, referrals, wallets, payments).
- `backend/src/modules/social/social.service.ts` and `youtube.service.ts` — confirmed YouTube is
  the only platform with real sync capability, and exactly how it's gated.
- `backend/src/modules/referrals/referrals.service.ts` — confirmed no commission/payout logic
  exists anywhere.
- `backend/src/modules/wallets/wallets.schemas.ts` and `wallets.service.ts` — confirmed
  addresses are never verified and address/network are immutable after creation.
- Every frontend component actually rendering these flows: `social-account-card.tsx`,
  `metrics-submit-dialog.tsx`, `admin-social-metrics-panel.tsx`, `referral-code-card.tsx`,
  `redeem-referral-form.tsx`, `add-wallet-dialog.tsx`, `wallet-card.tsx`,
  `admin-brands-page.tsx`, `admin-creator-detail-page.tsx`, `account-status-toggle.tsx`,
  `confirm-dialog.tsx`, `admin-billing-detail-page.tsx`, `admin-submissions-panel.tsx`,
  `creator-apply-dialog.tsx`, `creator-campaign-detail-page.tsx`,
  `brand-submissions-panel.tsx`, `brand-campaign-detail-page.tsx`,
  `accept-invite-page.tsx`, `create-invitation-dialog.tsx`.

Per the task's instruction, the prior architecture audit / coverage report / Task 4 and 4.1
reports were treated as historical context, not ground truth — every claim about current
behavior in this report is backed by a source read performed during this task, not carried over
from an earlier report.

## 3. Test cases added, by portal/workflow

| File | Tests | Workflow |
|---|---|---|
| `e2e/tests/brand/invitation-lifecycle.spec.ts` | 6 | Full invitation lifecycle: valid create→accept→portal access→re-login; expired; revoked; reuse-after-accept; tampered token; unrelated authenticated Creator accepting a Brand invitation |
| `e2e/tests/admin/confirmation-dialogs.spec.ts` | 5 | Creator deactivation/reactivation; Brand deactivation/reactivation; invitation revocation; invoice issuance; the confirmed Verify-payment gap |
| `e2e/tests/creator/social-metrics.spec.ts` | 4 | Self-reported submission flow; Admin review flow; YouTube-unavailable fallback; Creator-cannot-reach-admin-route authorization |
| `e2e/tests/creator/referrals.spec.ts` | 4 | Own-code visibility + self-referral block; real redemption + duplicate/mutual-loop blocks (via fresh identities); cross-user isolation; unknown-code 404 |
| `e2e/tests/creator/wallet.spec.ts` | 3 | Add/verify-Unverified/set-primary/remove via real UI; address/network immutability; cross-user ownership isolation |
| `e2e/tests/workflows/browser-journeys.spec.ts` | 4 | Browser-level upgrades to XPT-004, XPT-005, XPT-006, XPT-007 |
| **Total new** | **26** | |

Existing coverage that was **not duplicated**, because it already existed and was adequate on
inspection: XPT-001 (public inquiry→admin) and XPT-002/XPT-003 (brand draft→review→activation)
already had dedicated browser-level coverage from Tasks 2–4
(`ui-verification.spec.ts`, `xpt-003-campaign-review-activation.spec.ts`); the core
brand/creator/admin portal smoke tests, tenant-isolation tests, and negative-business-rule tests
from Tasks 2–4 were left untouched.

## 4. Browser-level vs. API-level coverage

Task 3 verified all seven cross-portal journeys (XPT-001–007) primarily through authenticated
API requests, with real browser interaction layered onto only three. This task closes that gap
for the remaining four, while deliberately not re-doing the three that already had it:

| Journey | Task 3 (API) | Task 3 (browser) | Task 5 addition |
|---|---|---|---|
| XPT-001 Inquiry→Admin | ✅ | ✅ (`ui-verification.spec.ts`) | — (already covered) |
| XPT-002/003 Brand draft→review→activation | ✅ | ✅ | — (already covered) |
| XPT-004 Creator apply→accept→participation | ✅ | — | ✅ real `CreatorApplyDialog` interaction |
| XPT-005 Submission review (incl. brand forward) | ✅ | — | ✅ real `BrandSubmissionsPanel`, incl. the "Submissions" tab |
| XPT-006 Billing evidence upload/verification | ✅ | — | ✅ real `<input type="file">` upload |
| XPT-007 Creator payment→earnings visibility | ✅ | — | ✅ real Earnings page render |

All four new browser-level tests drive the actual rendered UI (dialogs, tabs, file inputs, real
button clicks) rather than asserting against API responses alone. The pre-existing API-level
coverage for all seven journeys (`xpt-00N-*.spec.ts`) was left in place, not replaced — the two
layers are complementary, not redundant.

## 5. Brand invitation lifecycle — findings

Confirmed directly in `invitations.service.ts`:
- `INVITATION_TTL_MS` is a real, fixed 7-day window — **not re-derived or shortened for testing.**
- `listBrandInvitations` computes `expired` on **read** (`status === "PENDING" && expiresAt <
  now`), never as a second persisted state — consistent with the "expired-on-read" pattern used
  elsewhere in this codebase (e.g. Phase 8's `OVERDUE`).
- `revokeBrandInvitation` only allows revoking a `PENDING` invitation (409 otherwise).
- `findValidInvitationByToken` requires both `status === "PENDING"` and `expiresAt` in the future
  — a revoked or expired invitation fails identically from the caller's perspective.

**The one test-only seam:** `backend/e2e-setup/create-test-invitation.ts`. It calls the real
`createBrandInvitation()` service function (not a raw Prisma write) to produce a genuine
invitation, and only when `expired: true` is passed does it directly backdate that one row's
`expiresAt` to the past — the smallest change possible to test a real 7-day expiry
deterministically without sleeping for a week. No other invitation business rule was altered or
reimplemented for testing.

All 10 numbered lifecycle behaviors from the task brief were exercised: creation, recipient
preview, real-UI acceptance, subsequent login, expired rejection, revoked rejection, reuse
rejection (with a positive check that no duplicate account exists), tampered-token rejection
(with a check that the response body never leaks Prisma/SQL/stack text), and an unrelated
authenticated Creator accepting an unrelated Brand invitation without affecting either account.

## 6. Admin confirmation-dialog findings

Every dialog tested (Creator deactivation/reactivation, Brand deactivation/reactivation,
invitation revocation, invoice issuance) is the same shared `ConfirmDialog` component
(`src/components/shared/confirm-dialog.tsx`). For each: cancel sends no request and leaves
persisted state unchanged (verified via a fresh authenticated API read, not just the UI);
confirm sends the request and the UI/persisted state updates correctly.

**Confirmed gap, re-verified directly against current source (not inherited from Task 48/48.1's
claim):** `src/features/billing/components/admin-submissions-panel.tsx`, the "Verify payment"
and "Reject" buttons (around lines 164–180) call their mutation functions **directly on click**
— `onClick={() => void act(submission.id, "verify")}` — with no `ConfirmDialog`, no intermediate
step of any kind. Clicking "Verify payment" in the test produces no dialog at all; the mutation
is already in flight before the click handler returns. This is the exact gap Task 48 identified
and which Task 48.1 did not fix. Per this task's explicit instruction, this is reported as a
confirmed defect, not fixed — the smallest proposed fix would be wrapping both buttons in the
same `ConfirmDialog` pattern already used identically four other times in this same codebase
(`account-status-toggle.tsx`, the invitation-revoke button, the invoice-issue button), which is
a small, well-precedented, low-risk change for a future implementation task.

## 7. Social metrics / analytics findings

Confirmed in source: YouTube (`backend/src/modules/social/youtube.service.ts`,
`isYoutubeSyncConfigured()`) is the only platform with a real, officially-supported sync API; every
other platform is self-reported-only
(`src/features/social/components/social-account-card.tsx`'s `canSyncFromApi` gate). The E2E
environment's `.env.e2e` deliberately has no `YOUTUBE_API_KEY`, confirmed live via
`GET /api/auth/providers` returning `youtube.enabled: false` — this is the safe test seam the
task brief pointed to. **No test in this suite calls a real Google or YouTube service** — the
YouTube-fallback test adds a profile URL and asserts the card shows the same "Submit statistics"
self-reported flow as every other platform, never a real sync button.

Tested end to end via the real UI: adding a profile URL, submitting self-reported
followers/following/posts, seeing "Pending review," an Admin approving it from
`/app/admin/social-metrics`, and the Creator then seeing "Admin-reviewed" — with the UI
distinguishing self-reported origin from admin-reviewed status throughout (never presented as
"verified" in the API-verified sense). Authorization was confirmed at the route level: a Creator
session gets a flat 403 on the admin-only review route.

## 8. Referral findings

Confirmed directly in `backend/src/modules/referrals/referrals.service.ts`: **no commission,
revenue split, or payout amount is calculated or stored anywhere in this module.** Tests
therefore assert only what the implementation actually does — code visibility, self-referral
rejection (400), successful redemption and its persistence, duplicate-redemption rejection (409),
mutual-loop rejection (409), cross-user isolation, and unknown-code rejection (404, not a 500).
No test asserts or implies any reward/earnings consequence of a referral, per the task's explicit
instruction not to invent one.

## 9. Wallet findings

Confirmed directly in `wallets.schemas.ts`/`wallets.service.ts`: no code path ever sets a wallet's
status to `VERIFIED`; `updateWalletSchema` has no `address`/`network` fields at all (sending them
anyway is silently ignored, not rejected — confirmed by test); there is no private-key or
seed-phrase field anywhere in the schema or the UI. Tested via the real UI: client-side address
validation, adding a wallet, seeing it marked "Unverified," setting it primary, and removing it
through the real `ConfirmDialog`. A page-text check confirms the UI never implies the platform
holds keys, verifies balances, or settles transactions — scoped to the wallet card itself (the Add
Wallet dialog's own reassurance copy, "we never ask for a private key or seed phrase," legitimately
contains those words in a denial and is asserted present separately, not flagged as a violation).
Cross-user ownership isolation was confirmed at the API level (403/404 on id substitution).

## 10. Cross-portal journey coverage detail

See §4's table for the browser/API split. Specific findings from implementing the four new
browser-level journeys:

- **XPT-005**: `BrandSubmissionsPanel` only renders once the "Submissions" tab is selected —
  `brand-campaign-detail-page.tsx`'s `<Tabs defaultValue="overview">` does not show it by
  default. This is normal tabbed-UI behavior, not a defect; the test clicks the tab first.
- **XPT-006**: the real file input (`#proof-file`) accepts a genuine in-memory PDF buffer via
  Playwright's `setInputFiles`, and Admin's own review UI picks up the resulting submission —
  the full evidence-upload path was driven through actual browser file-input semantics, not a
  mocked multipart body.
- **XPT-007**: the real Earnings page renders the Admin-recorded payment with the exact
  formatted amount (`formatCents`).
- **XPT-004**: see §11 — this journey surfaced a genuine application-level race condition.

## 11. Confirmed defects — exact references

### 11.1 No confirmation dialog on Verify/Reject payment (re-confirmed, not fixed)
**File:** `src/features/billing/components/admin-submissions-panel.tsx`, lines ~164–180.
**Impact:** an admin can irreversibly verify or reject a brand's payment evidence with a single
accidental click, with no "are you sure" step — inconsistent with every other equivalently
destructive/high-consequence action in this same codebase. See §6 for detail and proposed fix.

### 11.2 `CreatorApplyDialog` can be unmounted before its own success state is observed
**Files:** `src/pages/creator/creator-campaign-detail-page.tsx` (conditional render at
`{!application && !participation && campaign.status === "ACTIVE" && !deadlinePassed && (<CreatorApplyDialog .../>)}`,
around line 172) and `src/features/campaign-management/components/creator/creator-apply-dialog.tsx`
(`handleSubmit`, lines ~32–45).

After a successful application, `CreatorApplyDialog` sets its own local
`submittedApplication` state to show a success view ("Application submitted" + a "Done" button),
and separately calls `onApplied()` → the parent's `refreshRelationship()`, which independently
refetches "my applications" and "my participations." As soon as that refetch resolves and finds
the new application, the parent's `!application` guard becomes false, and **the entire
`<CreatorApplyDialog>` element is removed from the tree** — including its own internal success
view — regardless of whether the user has acknowledged it yet. In this environment the refetch
reliably resolves fast enough that the dialog can vanish within the same second it appeared,
sometimes before a test assertion (or a real user) can act on it.

**Impact:** a real user who applies to a campaign may see the confirmation dialog disappear out
from under them before they can read it or click "Done" — not a security or data-integrity issue
(the application itself is created correctly either way; `sonner`'s own toast, rendered
independently by `AppLayout`, still shows "Application submitted" regardless of this race), but a
confusing UX glitch.

**Not fixed, per task policy** (no application-source change beyond the five additive
`data-testid` attributes described in §14) — the test (`browser-journeys.spec.ts`, XPT-004) was
adjusted to assert on the page-level toast rather than the dialog's internal state, since the
toast fires unconditionally regardless of which side of the race wins. **Proposed minimal fix for
a future task:** either stop unmounting `CreatorApplyDialog` on parent-level refetch success while
it's still open (e.g. gate the conditional render on a ref capturing "was this dialog opened this
session" in addition to `!application`), or move the success acknowledgment entirely into local
dialog state that doesn't depend on the parent's own independent data at all.

### 11.3 Two session-destruction bugs — found and fixed in test infrastructure (not application defects)
These are testing-infrastructure lessons, not application bugs — recorded here because they are
non-obvious and valuable for any future E2E work in this repository:

- **Shared-fixture variant:** driving `POST /api/auth/brand-invitations/:token/accept` (which
  calls `regenerateSession(req)` on success) through the suite's shared, persistent `creatorAPage`
  fixture destroyed that session's row in the session store for the rest of the entire run,
  breaking ~20 unrelated, previously-passing tests across the suite that rely on that same
  pre-captured session. **Fixed** by using a disposable `registerFreshCreator()` identity instead
  of any shared role fixture for this specific test.
- **Duplicated-cookie variant:** even a brand-new, disposable identity's own separate
  `APIRequestContext` becomes stale once its `storageState()` is copied into a *second*,
  independent browser context that then triggers `regenerateSession()` — both copies pointed at
  the same underlying session-store row, and regenerating it from one side invalidates the other.
  **Fixed** by re-authenticating via a brand-new login (not reusing the original context) when a
  test needs to re-verify the original identity's state afterward.

## 12. Test results and counts

- **Before this task:** 117 tests (Tasks 2–4), all passing.
- **After this task:** 143 tests in 23 files — **26 new tests, zero tests removed or modified
  in previously-existing spec files** beyond the two infrastructure fixes in §11.3's shared-state
  lessons (which only changed *how* two tests acquire a session, not what they assert).
- **Final full-suite run:** 143/143 passed, 0 failed, 0 skipped, 0 retries needed.
- **Stability check:** the five previously-flaky files (the ones that needed iteration during
  development — `confirmation-dialogs.spec.ts`, `invitation-lifecycle.spec.ts`,
  `social-metrics.spec.ts`, `wallet.spec.ts`, `browser-journeys.spec.ts`) were re-run with
  `--repeat-each=2`: 44/44 executions passed, 0 failures, 0 retries.
- No retries are counted as additional unique tests anywhere in these figures.
- **Frontend Vitest suite:** 1115/1115 passed (87 test files), unaffected by this task's four
  `data-testid`-only source changes.
- **Typecheck** (`tsc -b --noEmit`): clean.
- **Lint** (`eslint .`): 0 errors; 3 pre-existing warnings, all unrelated to this task's changes
  (`react-refresh/only-export-components` in `auth-provider.tsx`, `theme-provider.tsx`,
  `button.tsx`).
- **Production build** (`vite build`): clean (one pre-existing chunk-size advisory, unrelated).
- **Backend Supertest suite:** intentionally **not run** against the E2E database, per the
  task's explicit safety instruction — no backend application source was changed this task (only
  a test-only, guard-checked `backend/e2e-setup/create-test-invitation.ts` script was added), so
  there was nothing in the backend application code for that suite to re-verify.

## 13. Database and evidence-storage safety

- All new test traffic (API calls, browser navigation, invitation creation/expiry, wallet
  creation, payment evidence uploads) was confined to the dedicated E2E backend (`:4100`),
  frontend (`:5174`), and database (`creator_league_e2e_test`) — confirmed via
  `backend/.env.e2e` and the `assertE2EDatabase()` guard present in every `backend/e2e-setup/`
  script.
- `backend/e2e-setup/create-test-invitation.ts` only ever calls the real
  `createBrandInvitation()` service function; the one direct-DB write (backdating `expiresAt`)
  is scoped to a single invitation row it just created.
- Evidence files uploaded during this task's tests (XPT-006's browser-driven file upload, the
  Verify-payment gap test's evidence PDF) remained inside the isolated
  `backend/.e2e-runtime/` storage root used by every prior E2E task — never a publicly-reachable
  path.
- No `prisma migrate reset` or other destructive database command was run at any point.
- No Playwright `storageState` file or other credential/cookie material was committed, logged, or
  otherwise exposed outside the local `e2e/.auth/` directory (gitignored, untracked).
- One piece of test-pollution cleanup was performed: this session's own earlier failed debugging
  runs (before the wallet-label-uniqueness fix in §14) had left ~10 orphaned wallets on the
  shared Creator B identity, all labelled `"E2E Test Wallet"`. These were removed via a one-off,
  `assertE2EDatabase()`-guarded script that deleted only rows matching that exact label prefix,
  confined to the E2E database; the script was deleted immediately afterward and is not part of
  the permanent test suite. No other identity's or dev/prod database's data was touched.

## 14. Application source changes (exhaustive list)

Exactly four files, five lines total, every change an additive `data-testid` attribute with
**zero behavior change** — the only kind of application-source edit this task's brief explicitly
pre-authorized ("Add `data-testid` only where necessary and without changing behavior"):

1. `src/features/social/components/social-account-card.tsx` — added
   `data-testid={\`social-account-card-${platform}\`}` to the root `<Card>` (+1 line).
2. `src/pages/admin/admin-brands-page.tsx` — added `data-testid="brand-row"` to the brand list's
   `<Card>` and `data-testid="invitation-row"` to the invitations list's `<Card>` (+2 lines).
3. `src/features/social/components/admin-social-metrics-panel.tsx` — added
   `data-testid="social-metric-submission-row"` to the submission `<Card>` (+1 line).
4. `src/features/finance/components/wallet-card.tsx` — added `data-testid="wallet-card"` to the
   root `<Card>` (+1 line).

Each was needed because a structural/text-based selector (`.locator("div").filter({hasText})`)
proved ambiguous once more than one visually-similar row existed on the page (multiple brands,
multiple pending submissions, multiple wallets) — the exact failure mode the task brief
anticipated when it pre-authorized this specific, narrow kind of change. No business logic,
validation, styling, or user-visible behavior was altered in any of the four files.

## 15. Working-tree reconciliation

Starting: 352 total (175 untracked / 30 deleted / 147 modified). Ending: 424 total (246
untracked / 30 deleted / 148 modified).

- **Untracked +71:** the entire `e2e/` directory is untracked (37 files total, unchanged from
  Task 2–4's count plus this task's 6 new spec files + 2 new helper files — `e2e/helpers/invitations.ts`
  and `backend/e2e-setup/create-test-invitation.ts`); the rest of the untracked delta is `docs/`
  report files accumulated across this entire multi-task campaign (Tasks 1 through 4.1's own
  reports), none created or touched by this task except the one being written now.
- **Deleted: unchanged at 30** — this task deleted nothing.
- **Modified +1:** net of the four files listed in §14 (which were already independently modified
  from earlier, unrelated phases of this project's history before this task touched them) against
  whatever baseline drift occurred between the Task 4.1 snapshot and now; no file was modified by
  this task that wasn't already going to appear in this list for other reasons, except the four
  in §14.

No file outside `e2e/`, `backend/e2e-setup/`, the four source files in §14, and this report was
created, modified, or deleted by this task.

## 16. Remaining gaps and explicit non-claims

- §11.1 and §11.2 are confirmed, unfixed application defects — both documented rather than
  silently patched, per task policy.
- The shared E2E identities (Admin, Brand A/B, Creator A/B) accumulate test data across repeated
  suite runs with no scheduled cleanup (extra pending social-metric submissions, extra
  admin-recorded payments, extra brand invitations). This task made its own new tests robust to
  that accumulation (unique per-run labels, `.first()`/`exact: true` matching scoped to what each
  test actually created) rather than adding a general-purpose cleanup mechanism, which was outside
  this task's authorized scope.
- Browser-level verification in this task is **genuine browser interaction** via Playwright's
  Chromium — unlike an earlier, different sandboxed environment mentioned in this project's
  history where Playwright's browser download could not complete, Playwright was fully
  operational here and every "browser-level" claim in this report reflects real DOM
  interaction, not an HTTP-level approximation.
- This report describes what was verified and what was found — **it does not claim the platform
  is production-ready.** Two confirmed defects remain open (§11.1, §11.2); test coverage, while
  substantially expanded, still does not cover every page/component in the application (see the
  "Known limitations" section of `CLAUDE.md` for the broader, still-accurate picture of what has
  never been covered by any automated test in this project, such as the original public
  marketing site's visual rendering).

## Explicit confirmation

No unauthorized application behavior was changed. The only application-source edits are the five
additive `data-testid` lines in §14. No destructive database or git operation was performed. No
credential, cookie, or storage-state material was exposed. No real external Google/YouTube
service was called by any test. HEAD remains `7961a488dfd3bd7bf647c5e9315ffa19c5a544c1`, exactly
as it was before this task began.
