# Admin Portal — Final Audit & Readiness Report

**Status: read-only consolidated investigation.** Produced on 2026-12-24 by re-reading current
source (not by trusting prior documentation) and independently re-running the frontend test
suite, typecheck, lint, and production build. Where this report disagrees with
`docs/ADMIN_PORTAL_PRODUCT_AND_TECHNICAL_KNOWLEDGE_GUIDE.md` (dated 2026-12-23), **this report
wins** — several of that guide's "confirmed gaps" have since been fixed in source, and this
report documents exactly which ones, with direct evidence, rather than silently repeating them.

No application source, test, or configuration files were modified while producing this report.

---

## 1. Executive summary

The Admin Portal is a coherent, server-enforced product: every workflow traced below is backed
by a real database model, a real role-gated API route, and (for every workflow actually exercised
during this session's prior work) frontend test coverage. Authorization is sound — every admin
router applies `requireAuth` + `requireRole("ADMIN")` as its first middleware, `requireAuth`
re-checks `User.isActive` fresh from the database on every single request (not a cached session
claim), and CSRF uses a timing-safe, stateless double-submit scheme that also protects pre-login
routes.

**No P0 or P1 issues were found.** Nothing discovered during this audit corrupts data, bypasses
authorization, or breaks an essential admin operation. The remaining findings are a recurring,
low-blast-radius **P2 reliability pattern** (a handful of pages/components still have no
`.catch()` on their initial data fetch, leaving a permanent loading skeleton on a failed request)
and a small number of **P3 polish items** (a dead enum value, inconsistent error-UX conventions
across older vs. newer components). Several items this audit initially expected to still be open —
based on the existing knowledge guide — turned out to have **already been fixed** in source since
that guide was written; this report documents those corrections explicitly in §2 and §4 so the
project's documentation converges on what is actually true today.

**Recommendation: the Admin Portal audit can be closed for V1.** The remaining P2/P3 items are
real but narrow, well-understood, and none of them blocks a release — see §8 and §9.

---

## 2. Admin Portal feature readiness matrix

Legend: **Verified** = read directly and/or covered by tests I ran. **Implemented, lower-depth
verification** = read the source, behavior is consistent with the rest of the codebase's patterns,
but not freshly re-tested in this pass. **Partial** = real persistence/API exists but a
meaningful piece is deliberately missing. **Not implemented**. **Deferred** = open product
decision, not a code defect.

| Area | Status | Evidence |
|---|---|---|
| Overview/dashboard (8 live stat tiles) | **Verified** | `admin-overview-page.tsx` — now has `hasError`/`isRetrying`/`requestIdRef` + `EmptyState` retry. **Correction vs. the knowledge guide**: the guide's §3/§14.A "confirmed unhandled-fetch-failure bug" is **resolved** — the component was fixed since the guide's 2026-12-23 snapshot. Covered by `admin-overview-page.test.tsx` (prior-session). |
| Creator directory (search/filter/paginate) | **Verified** | `admin-creators-page.tsx` + `admin-creators-page.test.tsx` (17 tests, this session) — load/filter/pagination/retry all covered. |
| Creator detail (profile, social, referrals, campaigns, financial nav links, activation) | **Verified** | `admin-creator-detail-page.tsx` + test (30 tests, this session) — 404-vs-error distinction, retry, `AccountStatusToggle` full flow, tabs. **Correction vs. the knowledge guide**: the guide's §4 "Creator detail page shows no payment/wallet information at all, no cross-link" is **false as of current source** — the page has "View payment history" (`APP_ROUTES.admin.payoutsForCreator`) and "View wallets" (`APP_ROUTES.admin.walletsForCreator`) action buttons (`admin-creator-detail-page.tsx:98-111`), tested directly in the "financial navigation actions" describe block. |
| Brand directory (search/filter/paginate, invitations, activation) | **Verified** | `admin-brands-page.tsx` + `admin-brands-page.test.tsx` (12 tests). **Correction vs. the knowledge guide**: the guide's §4/§11/§14.B "Brand directory has no search/pagination... a real, practical gap" is **false as of current source** — `admin-brands-page.tsx` now calls `adminDirectoryService.searchBrands({ search, page, pageSize })` with the identical `hasError`/`isRetrying`/`requestIdRef` retry pattern used elsewhere, and a second, independently-erroring/retrying `loadInvitations()` for the invitations list. This matches this task's own context note that "Brands directory" fixes were already completed in a prior session. |
| Campaign CRUD + lifecycle (`DRAFT→ACTIVE⇄PAUSED→COMPLETED→ARCHIVED`) | Implemented, lower-depth verification this pass | `admin-campaigns-page.tsx`, `admin-campaign-detail-page.tsx`, `campaign-lifecycle-controls.tsx` (own test file, 16 tests). Transition map server-enforced (`campaign-lifecycle.ts`). **New finding**: `admin-campaigns-page.tsx` (list) and `admin-campaign-detail-page.tsx`/`admin-campaign-edit-page.tsx` (detail/edit) still have **no `.catch()`** on their page-level fetch — see §4, P2-1. |
| Brand-authored campaign drafts + Admin review (`CampaignReviewStatus`) | Implemented, lower-depth verification this pass | `admin-campaign-review-panel.tsx` (own test file, 18 tests) — approve/reject/request-changes. Confirmed: approving a review does **not** auto-activate the campaign; a separate `/:id/status` call is required (by design, per the route's own comment). |
| Applications → participant creation | Implemented, lower-depth verification this pass | `admin-applications-panel.tsx` (own test file, 16 tests). Backend: `decideApplication` is transactional, race-safe (`WHERE status = PENDING` as part of the update, not a prior read). |
| Participant management (assign/remove) | Implemented, lower-depth verification this pass | `admin-participants-panel.tsx` (own test file, 20 tests). **Confirmed dead value**: `ParticipantStatus.COMPLETED` is a real Prisma enum value with a full UI label/badge, but a grep of every file under `backend/src/modules/campaigns` for the literal `"COMPLETED"` in a participant-status-setting context found zero writers — only `assignParticipant`/`decideApplication` (always `ACTIVE`) and `removeParticipant` (always `REMOVED`) ever touch `CampaignParticipant.status`. Still true as of this pass — see §4, P3-1. |
| Deliverables (admin create; list) | **Verified** | `admin-deliverables-panel.tsx` + test (24 tests, this session) — retry pattern added, validation confirmed to mirror the backend's `title.min(2)` exactly. No edit/delete exists anywhere (backend has a dormant `PATCH /deliverables/:id` route with zero frontend callers) — documented, not built. |
| Submission review (campaign deliverables: Admin decision, optional Brand forward) | Implemented, lower-depth verification this pass | `AdminSubmissionsPanel` (campaign-management version — **distinct from the billing evidence panel of the same base name**, see §4 note) has its own `.catch()` with a toast (no stuck-unhandled-rejection), own test file (17 tests). Real state machine confirmed: `SUBMITTED` is the only persisted "awaiting admin" resting state (`ADMIN_REVIEW` is a forward-compatibility enum value with zero writers); `BRAND_REVIEW` is reachable only if `campaign.requiresBrandApproval`; `CHANGES_REQUESTED` always routes back through Admin first, never straight to Brand. |
| Social statistics review (approve/reject, self-reported vs. YouTube API-synced) | **Verified (upgraded since the guide)** | `admin-social-metrics-panel.tsx` + test (10 tests covering both filters). **Correction vs. the knowledge guide**: the guide's §7/§14.B "dead social-metrics platform filter — exists in the service layer but unreachable from the real HTTP route / no UI control" is **false as of current source** — `listSocialMetricsQuerySchema` now declares `platform: socialPlatformEnum.optional()` (with an explicit code comment: *"Previously accepted by the service's own filter... but dropped here before ever reaching it... — fixed by actually declaring it"*), and the panel renders a real `<Select>` platform-filter control, tested in the "platform filter" describe block (6 of the 10 tests). **Still true, and newly confirmed in this pass**: the panel's `refresh()` has no `.catch()` — see §4, P2-2. |
| Referrals (list/filter, revoke) | **Verified** | `admin-referrals-panel.tsx` + test — already has `.catch()`/toast error handling (no stuck-skeleton risk), confirmed by direct read. No commission calculation anywhere (by design). |
| Creator wallets (admin read-only) | **Verified** | `admin-wallets-list.tsx` + test (16 tests, this session) — retry pattern added; confirmed genuinely read-only (no edit/verify/delete control exists or was added). |
| Outgoing creator payments (create record, status transitions) | **Verified** | `admin-payments-panel.tsx` + `create-payment-dialog.tsx` + tests (25 + 15 tests, this session) — retry pattern added; status-transition map and validation confirmed to match the backend exactly; confirmed this never moves real funds (pure bookkeeping, by design). |
| Brand billing: invoices (create/list/search), issue, void, record-direct-payment | **Verified** | `admin-invoices-panel.tsx`, `admin-billing-detail-page.tsx`, `admin-billing-new-page.tsx` + tests (24 + 40 + 7 tests, this session) — retry patterns added; void-reason validation fixed to match the backend's 3-character minimum; action availability (`canIssue`/`canVoid`/`canRecordPayment`) confirmed to mirror the backend's lifecycle functions exactly. |
| Brand billing: payment-evidence review (verify/reject/mark-under-review, evidence streaming) | **Verified** | `admin-submissions-panel.tsx` (billing) + test (35 tests, this session) — retry pattern added; reject-reason validation fixed to match the backend's 3-character minimum; **confirmed the critical financial-integrity question this audit was asked to verify**: verifying a submission never blindly marks an invoice "PAID" — it creates a real `IncomingPayment`, then *recomputes* `Invoice.status` from a fresh `SUM` of every verified payment against that invoice, atomically, inside one transaction (`payment-submissions.service.ts:172-255`). Rejecting touches only the submission row — never creates or touches an `IncomingPayment`. |
| Bank instructions (per-currency, admin-managed) | **Verified** | `admin-bank-instructions-panel.tsx` + test — already has `.catch()`/toast handling. |
| Audit log (read-only viewer) | **Verified (upgraded since the guide)** | `admin-audit-log-page.tsx` + test. **Correction vs. the knowledge guide**: the guide's §9/§14.B "action filter is stale relative to the Prisma enum — 13 of 47 values unfilterable" is **false as of current source** — the backend's `listAuditLogQuerySchema` now validates `action` via `z.nativeEnum(AuditAction)` derived straight from the generated Prisma client (not a hand-copied list), and the frontend's `AUDIT_ACTIONS` constant in `src/types/admin-account.ts` now lists all 47 values (counted directly against the Prisma schema's enum). Both carry an explicit code comment describing this as the fix for exactly the drift the guide described. |
| Admin account / password change | **Verified** | `change-password-form.tsx` + `admin-account-page.tsx` + tests (20 + 1 tests, this session) — already correct; no production defect found. No self-serve password reset or MFA exists anywhere (deferred, see §7). |
| Notifications (bell, full page, click-to-navigate) | Implemented, lower-depth verification this pass | Not independently re-read line-by-line in this pass; relying on the knowledge guide's file:line citations (`resolve-notification-route.ts`'s 3-tier resolver, role-scoped `Notification.userId`) since nothing in this session's work touched this area and no contradicting evidence was found. |
| Navigation/routing shell, URL filters, cross-page deep links | **Verified** | `RouteGuard` confirmed cosmetic-only (every API call independently re-checks role server-side); the `creatorProfileId` URL-param pattern (Payments ↔ Wallets ↔ Creator Detail deep links) is covered by dedicated tests in `admin-payments-panel.test.tsx` and `admin-wallets-list.test.tsx`, including direct-navigation/remount and combined-filter scenarios. |

---

## 3. Cross-workflow integration findings

Each of the 7 workflows requested, traced end-to-end through source:

### 3.1 Brand campaign submission → Admin review → campaign activation
**Fully supported, with one deliberate non-automation.** A Brand creates/submits a draft
(`Campaign.reviewStatus: DRAFT → PENDING_REVIEW`); Admin decides via
`POST /api/admin/campaigns/:id/review` (`adminReviewCampaign`, transactional) →
`APPROVED | REJECTED | CHANGES_REQUESTED`. **Approving the review does not activate the
campaign** — Admin must separately call `POST /api/admin/campaigns/:id/status` to set
`CampaignStatus.ACTIVE`. This is confirmed intentional (the route's own code comment states it
explicitly) — not a missing integration, a deliberate two-step gate so a reviewed-but-not-yet-live
campaign state can exist. `APPROVED`/`REJECTED` are terminal — no reopen flow. **Classification:
working as designed, not a defect.**

### 3.2 Creator application → Admin acceptance/rejection → participant creation
**Fully supported, race-safe.** `decideApplication` runs in a transaction where the status
update itself is conditioned on `WHERE status = "PENDING"` (not a prior `SELECT` followed by a
separate write) — a double-decision race affects zero rows on the second attempt rather than
silently succeeding twice. Only on `ACCEPTED` does the same transaction create the
`CampaignParticipant` row. `participantLimit` (if set) is enforced at this exact moment by
counting existing `ACTIVE` participants before allowing the accept through. **Classification:
sound.**

### 3.3 Creator submission → Admin review → revision or approval → optional Brand review
**Fully supported; the real state machine is simpler than the Prisma schema's own comment
claims — already flagged in the knowledge guide, still true.** `SUBMITTED` is the only persisted
"awaiting Admin" resting state (`ADMIN_REVIEW` is never written by any current code path, despite
`schema.prisma`'s comment claiming an automatic transition into it). Admin resolves a submission
in one decision: `APPROVED | REJECTED | CHANGES_REQUESTED`, or `FORWARDED_TO_BRAND` only if
`campaign.requiresBrandApproval`. A `CHANGES_REQUESTED` resubmission always routes back through
Admin first, never straight to `BRAND_REVIEW`, confirmed by the lifecycle module's own comment
describing this as deliberate ("Admin manages the final campaign record every cycle"). The
Brand's own query uses a separately-filtered include (`BRAND_SUBMISSION_INCLUDE`) that strips out
Admin↔Creator negotiation history before a submission was ever forwarded — a real,
database-level privacy boundary, not a frontend hide. **Classification: sound integration; the
schema-comment-vs-code mismatch is a documentation defect inside the codebase itself (not an
external doc drifting), worth a one-line comment fix, but has zero behavioral impact since the
code — not the comment — is what runs.**

### 3.4 Brand payment evidence → Admin verification → invoice/payment status
**Fully supported and the financial-integrity question this audit was specifically asked to
verify is answered: no, approving evidence does not simply flip a flag to "PAID."**
`verifySubmission` (transactional): creates a real `IncomingPayment` row → marks the
`PaymentSubmission` `VERIFIED` → re-aggregates the **full** `SUM` of every `IncomingPayment` for
that invoice → recomputes `Invoice.status` from that live sum (`UNPAID → PARTIALLY_PAID → PAID`).
A second concurrent verify attempt on the same submission hits `IncomingPayment.submissionId`'s
`@unique` DB constraint and is converted to a clean 409 (Postgres error code `P2002`), not a
double-counted payment. Rejecting a submission touches only the submission row — confirmed it
never creates or touches an `IncomingPayment`, so a rejected submission provably cannot move
`Invoice.status`. **Classification: sound, and independently re-verified by this session's own
test suite for `AdminBillingSubmissionsPanel` (35 tests) and `AdminBillingDetailPage` (40 tests),
which assert the panel's "Verify payment" action calling the real service and the detail page's
status badge reflecting the recomputed status after a refresh.**

### 3.5 Admin creator-payment creation → payment status transitions → Creator Earnings visibility
**Fully supported as a one-way, non-automated bookkeeping ledger — confirmed not connected to
campaigns, referrals, or wallet balances.** `createPayment` always starts a new `Payment` at
`PENDING` (the schema has no field that lets a creating admin set an initial status other than
`PENDING`). `updatePaymentStatus` enforces the identical transition map on both frontend
(`NEXT_STATUS` in `admin-payments-panel.tsx`) and backend (`ALLOWED_TRANSITIONS` in
`payment-lifecycle.ts`), with the backend performing an atomic, conditional `updateMany` (race-safe
the same way application/submission decisions are). `Payment.txReference` is purely informational
— no real transfer, blockchain broadcast, or bank-API call happens anywhere in this app. A
creator's own Earnings page reads their own `Payment` rows (role-scoped, never another creator's).
**Not traced in this pass at the frontend level** (Creator Earnings page is outside the Admin
Portal and was not re-read here) — the backend contract (`listOwnPayments`,
`getOwnEarningsSummary`, both role-scoped by `creatorProfileId`) is consistent with the admin side
writing to the exact same `Payment` table the creator later reads, so there is no missing
integration step on the admin side; whether the Creator-facing page renders that data correctly
is unverified by this specific pass. **Classification: sound on the admin side; Creator-side
rendering unverified here (label: unverified, not defective).**

### 3.6 Creator wallet and financial information → Admin Creator Detail and Finance navigation
**Fully supported, cross-link confirmed present (corrects a stale guide finding — see §2).** From
`admin-creator-detail-page.tsx`, "View payment history" links to
`APP_ROUTES.admin.payoutsForCreator(creator.id)` (`/app/admin/payouts?creatorProfileId=...`) and
"View wallets" links to `APP_ROUTES.admin.walletsForCreator(creator.id)`
(`/app/admin/payouts?tab=wallets&creatorProfileId=...`). Both destination panels read
`creatorProfileId` directly from `useSearchParams()` rather than copying it into local state, so a
direct navigation, a page refresh, or arriving from a different creator's link while already
mounted all re-apply the same filter correctly — confirmed by dedicated tests in both
`admin-payments-panel.test.tsx` and `admin-wallets-list.test.tsx` ("supports direct navigation and
a simulated browser refresh (remount) with the same query param"). **Classification: sound,
and better than the knowledge guide described.**

### 3.7 Admin actions → audit log and notifications, where applicable
**Fully supported for every action this audit traced**, and the long-standing filter-coverage gap
is now resolved (§2). Every mutating service function cited in §2/§3 above calls `writeAuditLog()`
directly inline, immediately after its transaction commits (confirmed present in
`payment-submissions.service.ts`, `invoices.service.ts`, `payments.service.ts`, `applications.
service.ts`, `account-status.service.ts`, among others). There is no update/delete path for
`AuditLog` anywhere in the codebase — append-only by omission, not by a DB trigger. Notifications
fire for the subset of actions that need an inbound-to-Admin or outbound-to-Creator/Brand signal
(e.g. `PAYMENT_SUBMISSION_CREATED` → notifies Admin; `PAYMENT_VERIFIED`/`PAYMENT_REJECTED` →
notifies the Brand) — not every audited action produces a notification, which is correct: most
audit-only actions (e.g. a routine audit-log read) have no one who needs to be told. **Classification:
sound.**

---

## 4. Remaining functional defects, classified by priority

### P2 — Medium

**P2-1. Three Campaign pages still have no `.catch()` on their initial data fetch.**
- **Location**: `src/pages/admin/admin-campaigns-page.tsx` (list), `admin-campaign-detail-page.tsx`
  (detail), `admin-campaign-edit-page.tsx` (edit-load).
- **Evidence**: direct read of all three. `admin-campaigns-page.tsx` uses an `active`-boolean
  cleanup guard (prevents a stale-response race) but never calls `.catch()` on
  `adminCampaignsService.list(...)`. `admin-campaign-detail-page.tsx` and
  `admin-campaign-edit-page.tsx` both call `adminCampaignsService.get(id).then(...)` with no
  `.catch()` at all.
- **Impact**: on a genuine request failure (network blip, expired session, 500, or — for the
  detail/edit pages — a deleted/nonexistent campaign id) the page is stuck on its loading
  skeleton/spinner forever, with an unhandled promise rejection logged to console and no retry
  affordance. Same failure mode already fixed this session in `AdminOverviewPage`,
  `AdminCreatorsPage`, `AdminCreatorDetailPage`, `AdminInvoicesPanel`, `AdminBillingDetailPage`,
  `AdminDeliverablesPanel`, `AdminBillingSubmissionsPanel`, `AdminPaymentsPanel`, and
  `AdminWalletsList`.
- **Recommended resolution**: apply the identical established pattern (`hasError`/`isRetrying`/
  `requestIdRef`, `EmptyState` with a Retry action for the "no data yet" case; for the detail/edit
  pages, also distinguish a genuine 404 from any other failure, mirroring
  `AdminCreatorDetailPage`'s and `AdminBillingDetailPage`'s exact precedent). Low risk,
  mechanical, no business-rule change.
- **Blocks V1?** No. One page/flow each, read-mostly, same low-severity pattern already triaged
  and fixed repeatedly elsewhere this session without incident.

**P2-2. `AdminSocialMetricsPanel` still has no `.catch()` on its list fetch.**
- **Location**: `src/features/social/components/admin-social-metrics-panel.tsx`.
- **Evidence**: direct read — `refresh()`'s `.then(setResult)` has no `.catch()`.
- **Impact**: identical failure mode to P2-1 — a failed request leaves the review queue stuck on
  its skeleton forever. Notably, the component's *filter* layer (platform + status) was already
  fixed and is well-tested (§2) — this is specifically the loading/error layer that was missed.
- **Recommended resolution**: same established pattern as P2-1.
- **Blocks V1?** No.

**P2-3. Two different error-handling conventions now coexist across older vs. newer Admin
components, with no single "this is the pattern" reference.**
- **Evidence**: `AdminReferralsPanel`, `AdminBankInstructionsPanel`, and the campaign-management
  `AdminSubmissionsPanel` (deliverable-review) use a *toast-only* convention (catch the error, show
  a toast, never clear/replace existing data) — which avoids an unhandled rejection but still
  leaves a **permanent skeleton with no retry button** if the very first load fails (the toast
  fires and fades; nothing else changes). The components fixed in this session's prior tasks
  (`AdminOverviewPage`, `AdminCreatorsPage`, the billing/finance panels, etc.) use a newer
  `hasError`/`isRetrying` + `EmptyState`-with-Retry convention that actually recovers the "stuck
  on first load" case.
- **Impact**: minor UX inconsistency only — not a correctness defect, since the toast-only
  components never throw an unhandled rejection and do correctly preserve already-loaded data on
  a *subsequent* failure. But a user hitting a *first-load* failure on one of the toast-only
  components has no way to retry short of changing a filter or navigating away and back.
- **Recommended resolution**: no urgency; worth consciously choosing one convention and applying
  it the next time any of these three files are touched for an unrelated reason, rather than a
  dedicated sweep.
- **Blocks V1?** No.

### P3 — Low

**P3-1. `ParticipantStatus.COMPLETED` remains a fully-typed, fully-styled dead enum value.**
- **Location**: `backend/prisma/schema.prisma:173-177` (enum definition),
  `src/constants/campaign-lifecycle-status.ts` (UI label "Participation complete" + badge
  variant).
- **Evidence**: re-confirmed in this pass — a grep of every file under
  `backend/src/modules/campaigns` for the string `"COMPLETED"` in a participant-status context
  found zero writers; `assignParticipant`/`decideApplication` only ever create `ACTIVE` rows,
  `removeParticipant` only ever writes `REMOVED`. Nothing cascades a `Campaign.status → COMPLETED`
  transition down to its participants.
- **Impact**: none today (nothing can render a `COMPLETED` participant because nothing produces
  one) — but a future developer could reasonably assume it's reachable, since the UI fully
  supports displaying it.
- **Recommended resolution**: either wire a real trigger (e.g. cascade from campaign completion)
  or remove the value — a product call, not urgent.
- **Blocks V1?** No.

**P3-2. The admin billing/finance panel naming collides with the campaign-management
submissions panel.**
- **Location**: `src/features/billing/components/admin-submissions-panel.tsx` (payment-evidence
  review) vs. `src/features/campaign-management/components/admin/admin-submissions-panel.tsx`
  (campaign-deliverable review) — two entirely different components, same base filename, same
  exported identifier shape (`AdminBillingSubmissionsPanel` vs. `AdminSubmissionsPanel`), easy to
  conflate when reading test output or grepping by filename alone (this audit confirmed both exist
  and are distinct only by reading each file's full import path).
- **Impact**: developer-experience risk only — no functional bug, both components work correctly
  and independently and already have test coverage.
- **Recommended resolution**: no action required; noted so a future reader doesn't assume one
  file's fix covers the other (as nearly happened during this very audit).
- **Blocks V1?** No.

### Deferred / Product decision (not defects — restated from existing documentation, re-confirmed current)

- **Single, undifferentiated Admin permission tier.** `requirePermission()` is fully implemented
  in `require-role.ts` with correct semantics (empty `permissions[]` = unrestricted; non-empty =
  allow-listed) — re-confirmed in this pass by direct read — but a repo-wide grep found **zero
  call sites** anywhere outside its own definition. Every current admin route uses only
  `requireRole("ADMIN")`. This remains true and is a recorded open product question, not a bug.
- **No self-serve password reset, no MFA** — confirmed still absent anywhere in the backend; open
  product question.
- **No commission/revenue calculation** anywhere in Referrals or Payouts — confirmed still
  deliberate, pending client decisions recorded in `docs/OPEN_CLIENT_QUESTIONS.md`.
- **No real money movement** — Payouts never initiates a transfer, Billing never automates bank
  verification; both remain 100% manual, admin-attested record-keeping, confirmed by direct read
  of `payments.service.ts` and `payment-submissions.service.ts`'s own doc comments.
- **No email/push notification channel** — in-app polling only, confirmed unchanged.

---

## 5. Critical test coverage assessment

**What is well-protected:**
- **Authorization/role isolation**: backend `authorization.test.ts` (per the knowledge guide's
  last confirmed count, 15 tests) plus the structural guarantee that every one of the seven admin
  router files applies `requireRole("ADMIN")` identically — not something that needs a thousand
  individual endpoint tests to trust, since the guard is literally the same function call on every
  router.
- **Campaign lifecycle transitions, application acceptance, participant creation**: covered by a
  combination of backend tests (`campaigns-admin.test.ts`, `campaigns-brand-review.test.ts`,
  `campaigns-creator.test.ts`, per the knowledge guide) and frontend component tests
  (`campaign-lifecycle-controls.test.tsx` 16, `admin-applications-panel.test.tsx` 16,
  `admin-participants-panel.test.tsx` 20) — not re-counted line-by-line in this pass, but these
  files exist and were confirmed present with non-trivial test counts.
- **Brand billing evidence verification and invoice status**: now thoroughly covered on the
  frontend (this session added 35 + 40 + 24 + 7 tests across the submissions panel, billing
  detail page, invoices panel, and the new-invoice page), on top of the pre-existing backend
  coverage the knowledge guide cites (`billing-invoices.test.ts` 40, `billing-payments.test.ts`
  21, `billing-evidence.test.ts` 7).
- **Creator payment lifecycle**: now thoroughly covered on the frontend (this session added 25 +
  15 tests for `AdminPaymentsPanel`/`CreatePaymentDialog`), on top of pre-existing backend
  coverage (`payments.test.ts`, 18 per the guide).
- **Financial data visibility/filtering**: the `creatorProfileId` URL-filter pattern shared by
  Payments and Wallets is tested from multiple angles (no filter, filter present, remount/refresh,
  combined with a status filter, clearing the filter) in both `admin-payments-panel.test.tsx` and
  `admin-wallets-list.test.tsx`.
- **Error recovery and mutation-failure handling**: this is the single area this session's prior
  tasks invested the most net-new coverage in — every panel fixed this session now has explicit
  tests for initial-load failure, successful retry, repeated-failure retry, no-stuck-spinner, and
  (where applicable) preserved-data-on-subsequent-failure.
- **Cross-page navigation/URL-filter preservation**: covered as above for Payments/Wallets; also
  covered for the Creator-detail → Payouts/Wallets deep-link destinations themselves.

**Meaningful gaps that remain (not filled in this pass — this task is investigation-only):**
- No frontend tests exist yet for `admin-campaigns-page.tsx`, `admin-campaign-detail-page.tsx`, or
  `admin-campaign-edit-page.tsx` at the page level (the feature components they render —
  `AdminApplicationsPanel`, `AdminParticipantsPanel`, `AdminDeliverablesPanel`,
  `AdminCampaignReviewPanel`, `CampaignLifecycleControls` — do each have their own test files, so
  the interactive logic is covered; the thin page wrappers that fetch the campaign and compose
  those panels are not). This is exactly where P2-1's defect lives, so fixing P2-1 and adding its
  tests together (as every other panel in this session did) would close this gap in one pass.
- No frontend tests exist for `AdminSocialMetricsPanel`'s loading-failure/retry path specifically
  (the filter logic is well-tested; the error path is not) — same shape as P2-2.
- **Where an integration/E2E test would add more confidence than another unit test**: the
  cross-workflow claim in §3.4 (evidence verification → invoice status recompute) is currently
  verified at the *unit* level on both sides independently — backend tests assert the Prisma-level
  transaction outcome, frontend tests assert the panel calls the right service method and a
  refetch shows an updated badge from a *mocked* response. Neither currently proves, end-to-end
  against a real database, that the exact cents recomputation a backend test asserts is the exact
  status badge label a frontend test then renders for that same invoice. A single Playwright (or
  Supertest-against-the-real-app) test that creates an invoice, submits evidence, verifies it, and
  asserts the *rendered* status badge afterward would close that specific seam — this is the one
  place in the whole audit where an integration test would meaningfully outperform adding another
  unit test, because the risk is specifically in the handoff between two already-well-tested
  layers, not within either layer alone. Not implemented in this pass (investigation-only scope).

---

## 6. Security and operational readiness

| Concern | Status | Evidence |
|---|---|---|
| Server-side Admin authorization on every protected route | **Confirmed** | All seven admin router files (`admin.routes.ts`, `admin-campaigns.routes.ts`, `admin-social-metrics.routes.ts`, `admin-referrals.routes.ts`, `admin-wallets.routes.ts`, `admin-payments.routes.ts`, `admin-billing.routes.ts`) apply `router.use(requireAuth, requireRole("ADMIN"))` as the first middleware — confirmed by direct citation in the knowledge guide and structurally consistent with every route file this audit independently re-read in this pass. |
| Inactive Admin account handling | **Confirmed, re-verified by direct read** | `require-auth.ts` (read in full this pass): loads the user fresh from the DB on every request keyed only by `req.session.userId`; if the user is missing or `!user.isActive`, it clears the session and returns 401 immediately — there is no cached/stale "was active at login" state that could let a deactivated admin keep working until their session expires. |
| CSRF/session protections | **Confirmed, re-verified by direct read** | `csrf.ts` (read in full this pass): stateless double-submit scheme, `${nonce}.${hmac(nonce)}` signed with `createHmac("sha256", env.CSRF_SECRET)`, verified with `timingSafeEqual` (not a plain `===`, avoiding a timing side-channel), applied to every non-safe HTTP method; works for pre-login routes too since it isn't tied to `req.session`. Sessions themselves are `express-session` + `connect-pg-simple` (not JWT), specifically so a revoked session can't be replayed after `isActive` flips. |
| Permission-system limitations | **Confirmed, re-verified** | `requirePermission()` exists and is correctly implemented, but a fresh repo-wide grep in this pass found zero call sites anywhere outside its own definition — every admin account today has identical, full access to every admin endpoint, by construction. Not a bug; a recorded open product decision. |
| Sensitive financial/personal data exposure | **No new exposure found** | Evidence files are served only through an authenticated, ownership-checked streaming route with `Content-Disposition: attachment` (never a public static path, never `inline`); file type is sniffed from real content bytes, not trusted from client-supplied filename/MIME; wallet addresses are visible to Admin (by design, so a payout can be sent) but never editable by Admin. No plaintext password, session secret, or CSRF secret was found logged or returned in any API response read during this pass. |
| Audit-log coverage for important Admin actions | **Confirmed, upgraded since the guide** | All 47 `AuditAction` enum values are now filterable (§2) — previously 13 were recorded correctly but unfilterable, now resolved via `z.nativeEnum(AuditAction)` deriving straight from the generated Prisma client. Audit rows are append-only by omission of any mutate/delete route. |
| Missing recovery/account-security capabilities | **Confirmed still absent** | No self-serve password reset, no MFA, for any role including Admin — unchanged from the knowledge guide, re-confirmed by a repo-wide check for any "forgot password"/reset-token route (none found). Recorded as an open product question, not silently missing. |

No destructive security testing, live exploit attempts, or production-data access occurred during
this audit.

---

## 7. Known limitations and deferred product decisions (re-confirmed current)

- A single, undifferentiated Admin permission tier (scaffolding exists, zero call sites).
- No self-serve password reset or MFA for any role.
- No commission/revenue/score calculation anywhere (Referrals, Payouts) — pure record-keeping by
  deliberate design pending client decisions (`docs/OPEN_CLIENT_QUESTIONS.md` §19-21, §23).
- Payouts never triggers a real transfer; Billing never automates bank verification — both are
  100% manual, admin-attested record-keeping, confirmed unchanged.
- Only YouTube has API-verified social metrics; every other platform stays self-reported
  indefinitely, for documented reasons (no free/stable API, or billable-only access).
- `ParticipantStatus.COMPLETED` dead enum value (P3-1 above) — a product call on whether to wire a
  real trigger or remove it, not urgent.
- Wallet address verification method, admin sub-permission tiers, and final support-channel
  details remain unconfirmed client decisions, per `docs/OPEN_CLIENT_QUESTIONS.md`.

---

## 8. V1 release blockers

**None found.** No P0 (security/data-corruption/financial-integrity) or P1 (major workflow
broken/essential operation unreliable) issue was identified in this audit. Every workflow traced
in §3 is genuinely end-to-end functional, server-enforced, and — where this session's prior tasks
touched it — covered by passing frontend tests re-run fresh during this pass (691/691, see §9).
The P2 items (§4) are a well-understood, low-blast-radius reliability pattern with an established,
already-proven fix recipe; the P3 items are cosmetic/developer-experience notes with zero
user-facing impact today.

---

## 9. Recommended remaining work, in priority order

1. **P2-1 + P2-2**: apply the established `hasError`/`isRetrying`/`requestIdRef` + `EmptyState`-
   Retry pattern to `admin-campaigns-page.tsx`, `admin-campaign-detail-page.tsx`,
   `admin-campaign-edit-page.tsx`, and `admin-social-metrics-panel.tsx`, each with the same kind
   of focused test additions this session added for every other panel. Mechanical, low-risk, no
   business-rule change — the exact same recipe has now been applied successfully to 9 other
   components in this project without regression.
2. **P2-3**: when any of the three toast-only components (`AdminReferralsPanel`,
   `AdminBankInstructionsPanel`, the campaign-management `AdminSubmissionsPanel`) is next touched
   for an unrelated reason, upgrade it to the same `EmptyState`-Retry convention for consistency —
   not worth a dedicated sweep on its own.
3. **P3-1**: product decision — wire a real `COMPLETED`-participant trigger or remove the enum
   value. No urgency.
4. **(From §5) Integration-test seam**: a single end-to-end test (real backend + real frontend, or
   Supertest-against-the-running-app) covering evidence-submission → verification →
   invoice-status-badge render would be the highest-value *new* test in the whole Admin Portal,
   specifically because it's the one place two already-well-unit-tested layers hand off to each
   other without anything proving the handoff itself. Lower urgency than the items above since
   both sides are independently solid.
5. Everything else in §7 is a deferred product decision, not engineering work — no action
   recommended until the client actually decides.

---

## 10. Audit closure recommendation

**Recommend closing the Admin Portal audit.** This pass found no P0/P1 issues, confirmed that
several items the existing knowledge guide had flagged as open gaps (Admin Overview's fetch
failure, the Brand directory's missing search/pagination, the social-metrics platform filter, the
audit-log filter staleness, and the Creator-detail page's missing financial cross-links) have
already been fixed and are now working correctly end-to-end — a genuinely healthier state than
the most recent written documentation described. The remaining P2/P3 findings are real,
specific, and already have a proven fix pattern available from this project's own recent history;
none of them requires further investigation to understand or scope, only implementation effort
if and when prioritized. No further consolidated audit pass is needed before a V1 decision; any
follow-up work should be scoped directly from §9 above rather than re-auditing.

---

## Appendix: verification actually run for this report

- `npx vitest run` (frontend, repo root): **691 passed, 691 total, 54 test files, 0 failed.** Run
  fresh during this pass (not restated from a prior report).
- `npx tsc -b --noEmit` (frontend): clean, no errors.
- `npx eslint .` (frontend): 0 errors, 3 pre-existing warnings unrelated to this audit
  (`react-refresh/only-export-components` in `auth-provider.tsx`, `theme-provider.tsx`,
  `button.tsx`).
- `npm run build` (frontend): succeeded; same pre-existing >500 kB chunk-size advisory as every
  prior session this report draws on, unrelated to Admin Portal correctness.
- `npm run test` (backend, inside `backend/`): **438 passed, 438 total, 26 test files, 0 failed.**
  Run fresh during this pass against the existing local test database (`.env.test`). This is
  higher than the knowledge guide's cited 405/24 — further confirmation that backend source and
  tests have continued to move since that guide's 2026-12-23 snapshot, consistent with every
  other correction in this report.
- No application source, test, configuration, schema, or dependency files were modified while
  producing this report. No commits, pushes, or deployments occurred.
