# Creator Portal — Consolidated Roadmap Validation & Implementation Plan

**Status**: Planning only, revision 2. No source code, schema, tests, or configuration were
modified to produce this document — before writing this revision, the working tree was
re-diffed against the baseline `git status` captured at the start of the original planning task
(130 pre-existing modified/deleted files from earlier, separately-completed phases of this
project); the only difference found was this document itself. This revision incorporates 11
explicit scope and policy decisions from the user, made after reviewing revision 1. **Per the
user's explicit instruction, anything described below as "deferred" is deferred — it is not
approved scope and must not be implemented under this plan.**

---

## 0. What changed in this revision

| # | Decision | Effect on the plan |
|---|---|---|
| 1 | Earnings must never combine currencies; pending/processing totals must also stay currency-specific; Creator Payments stay structurally separate from Brand Billing | Phase 1's earnings fix is now a **per-currency summary restructuring**, not a one-line calculation fix — the response shape changes |
| 2 | One creator-specific availability predicate; excludes inactive/expired/already-applied/already-participating; must never touch My Applications/My Campaigns history | Phase 2's predicate scope is now explicit and bounded |
| 3 | Submission history must show current + previous versions with their statuses and review feedback, preserving Admin/Brand privacy separation | Phase 2's version-history item is expanded and now carries an explicit schema-verification flag |
| 4 | Notifications limited to exactly 4 prioritized events; correct recipients, post-commit ordering, and duplicate prevention are mandatory | Phase 3's scope is now fixed at 4 events with explicit per-event guard verification |
| 5 | No global wallet-address uniqueness; duplicates are informational, not suspicious; admin warning deferred unless safe | Wallet-collision flag (previously unscheduled but implied) is now **explicitly deferred**, not a candidate for any phase |
| 6 | Admin `reviewNote` is **not** shown to creators; remains undecided | PD11 item (C12) removed from all active phases, moved to deferred/undecided |
| 7 | No ordinary edit/delete for Creator Payments; audit trail preserved; correction needs separate design | E4 removed from all active phases, moved to deferred |
| 8 | Impact Card excluded entirely — no model, no public endpoint | The former Phase 7 is deleted from the roadmap entirely, not just postponed |
| 9 | Social-account deletion, referral links, payment-wallet selection, notification deletion are not V1 prerequisites | P3, R1, W3, N3 removed from all active phases, moved to deferred |
| 10 | Dashboard pending-review conflation (D2) must be resolved explicitly | Resolved below with a stated recommendation, scheduled into Phase 2 |
| 11 | Reliability phase's file list must be reconciled with the actual audit, including both notification surfaces | Phase 4's file list corrected from an undercounted "six locations" to the accurate seven files |

---

## 1. Executive assessment (unchanged from revision 1)

The Creator Portal's core transactional workflow is real, backed by actual Prisma models and
server-enforced state machines, with strong backend test coverage and consistently
server-resolved ownership/role isolation. The gaps remain concentrated in three places: a
handful of genuine correctness bugs (the most serious being the Earnings currency issue this
revision directly addresses), a consistent "the action happens, but nobody is told" notification
gap, and zero frontend test coverage for any Creator-specific page or component. This revision
narrows the active work to exactly what the user has approved investigating further, while
explicitly refusing to treat anything else as silently in scope.

---

## 2. Decision 10 — resolving the Dashboard pending-review conflation (D2)

**Current behavior**: `backend/src/modules/campaigns/dashboards.service.ts:54-56` counts
submissions with `status: { in: ["SUBMITTED", "BRAND_REVIEW"] }` as a single "Pending reviews"
number. These are genuinely different states — `SUBMITTED` means an Admin hasn't looked yet;
`BRAND_REVIEW` means an Admin already acted and forwarded it, and now a Brand is deciding. A
creator looking at one combined number cannot tell which applies, and therefore cannot tell
whether anything is actually waiting on a person who hasn't engaged yet versus already progressing.

**Recommendation (this plan's chosen resolution, not a client-approved requirement)**: split the
single "Pending reviews" stat tile into two distinct tiles — **"Awaiting admin review"**
(`status: "SUBMITTED"`) and **"With brand for review"** (`status: "BRAND_REVIEW"`) — rather than
keeping one tile with a relabeled but still-ambiguous caption. A relabel alone (e.g. "In review")
would still hide the actual distinction the creator most wants to know (has anyone looked at this
yet). A split costs one extra stat tile and one extra backend `count()` call, and directly answers
the question the conflation was hiding. This is scheduled into **Phase 2** below, since it touches
the same `dashboards.service.ts` file as the availability-predicate fix.

---

## 3. Revised phase scope

### Phase 1 — Correctness fixes (currency, labeling, type sync)

**Objective**: fix bugs that produce wrong or misleading information, with no behavior-policy
questions attached, under the explicit constraint that currencies are never combined and Creator
Payments never share code or data with Brand Billing.

**Includes**:
- **Earnings currency restructuring (decision 1)**: `getOwnEarningsSummary()`
  (`backend/src/modules/payments/payments.service.ts:121-135`) must stop returning one flat
  `{ totalPaidCents, pendingCount, processingCount, failedCount }` object and instead return a
  **per-currency breakdown** — one entry per currency the creator has any payment record in, each
  carrying its own `totalPaidCents` (summed only within that currency), `pendingCount`,
  `processingCount`, and `failedCount` scoped to that currency. No implicit conversion anywhere;
  a currency with zero `PAID` payments still appears if it has pending/processing/failed records,
  so nothing is silently dropped. The frontend (`src/pages/creator/creator-earnings-page.tsx:33-37`)
  must render one group of stat tiles per currency instead of three flat tiles, each correctly
  passing its own currency code to `formatCents()` — removing the current unconditional
  `formatCents(summary.totalPaidCents)` call with no currency argument. The payment history list
  itself already shows `payment.currency` per row and needs no change.
- **Currency validation (E3)**: constrain `Payment.currency` to real ISO-4217 codes by reusing
  the existing `iso-currency-codes.ts` (frontend) / `currency-codes.ts` (backend) sets already
  built for Brand Billing — not duplicating the list, and not merging the two systems' code paths
  otherwise.
- **Explicit non-goal, restated as a guardrail**: this phase must not introduce any shared
  model, query, or service function between Creator Payments and Brand Billing's
  `Invoice`/`IncomingPayment`. They remain two independent systems, as confirmed by this
  session's own investigation (zero shared `prisma.payment`/`prisma.invoice` call sites).
- **A2**: Analytics caption reads `latest.source` instead of hardcoding "Self-reported".
- **P1/A1**: remove the two internal-doc-path strings from Profile/Analytics page copy.
- **C4**: fix the "Closing today" mislabel for an already-expired deadline.
- **N1**: sync the frontend `NotificationType` union with the real 9-value backend enum —
  required before Phase 3 adds more values.

**Exact files/services likely to change**:
- Backend: `backend/src/modules/payments/payments.service.ts` (response shape change),
  `backend/src/modules/payments/payments.schemas.ts` (currency validation).
- Frontend types: `src/types/finance.ts` (`EarningsSummary` interface changes from a flat object
  to an array of per-currency entries — this is a breaking shape change for any other consumer of
  this type; confirmed during this revision that `creator-finance.service.ts` and
  `creator-earnings-page.tsx` are its only two consumers).
- Frontend: `src/pages/creator/creator-earnings-page.tsx` (restructured stat-tile rendering,
  looped per currency), `src/features/finance/components/create-payment-dialog.tsx` (currency
  input becomes a constrained selector instead of free text), `src/pages/creator/creator-analytics-page.tsx`,
  `src/pages/creator/creator-profile-page.tsx`, `src/utils/format.ts`,
  `src/features/campaign-management/components/creator/creator-discovery-tab.tsx`,
  `src/types/notification.ts`.

**Backend dependencies**: reuse the existing currency-code `Set`; no new utility.

**Database/migration requirements**: none — every fix here is query/display logic, not a schema
change.

**Product decisions required**: none.

**Security/privacy implications**: none.

**Shared Brand/Admin regression risk**: the Admin "create payment" dialog's currency field
(`create-payment-dialog.tsx`) is Admin-facing — changing it from free text to a constrained
selector must be verified from the Admin role's perspective, not just the Creator-facing summary
page. `daysUntil()` in `format.ts` is a shared utility; confirm no other caller (Brand/Admin
campaign views) relies on its current unclamped negative-number behavior before changing it.

**Backend tests**: a summary test asserting two `PAID` payments in different currencies for one
creator produce **two separate entries**, never one combined number; a test confirming a
non-ISO currency string is rejected on payment creation.

**Frontend tests**: Earnings page renders one stat-tile group per currency with correct
per-currency formatting; Analytics card renders "API-verified" caption for an `API_VERIFIED`
source submission; no internal doc-path string renders anywhere on Profile/Analytics.

**Browser tests**: visually confirm the Earnings page with payments in two currencies never shows
a single combined figure; confirm the Analytics caption/badge agree; confirm the Admin create-payment
currency field is now a constrained selector.

**Acceptance criteria**: a creator with payments in two currencies sees two clearly separated
totals, never one summed/mislabeled figure; a non-ISO currency can never be entered anywhere in
this system; a synced YouTube account's Analytics card never says "Self-reported"; no internal
file path is ever visible in rendered UI; the frontend notification type list matches the backend
enum exactly.

---

### Phase 2 — Campaign availability, Dashboard review-stage split, submission history

**Objective**: build the one creator-specific availability predicate the audit called for, resolve
the Dashboard's pending-review ambiguity (decision 10), and let creators see what they're
supposed to submit against and what happened to every version they already submitted — without
touching any historical view.

**Includes**:
- **Decision 2 — one shared availability predicate**: a single function (recommended name:
  `isCampaignAppliableByCreator()`), excluding: campaigns not in `ACTIVE` status, campaigns whose
  `applicationDeadline` has passed, campaigns the creator has already applied to (any existing
  `CampaignApplication` row, regardless of its status), and campaigns the creator is already an
  active participant in. Used **only** by: the Dashboard's "available campaigns" count
  (`dashboards.service.ts:51`) and the Discovery tab's list/count
  (`backend/src/modules/campaigns/campaigns.service.ts:185-190`, `listCampaignsForCreator`) and its
  deadline badge (`creator-discovery-tab.tsx:88,101`). **Explicitly must not be applied to** `My
  Applications` or `My Campaigns` — those pages continue showing full historical state (including
  expired, rejected, withdrawn, and completed items) exactly as today. This boundary must be
  covered by a regression test specifically asserting those two historical views are unchanged.
- **Decision 10 — Dashboard review-stage split**: replace the single "Pending reviews" stat tile
  with two: "Awaiting admin review" (`SUBMITTED`) and "With brand for review" (`BRAND_REVIEW`),
  per the recommendation in §2 above.
- **C1**: render `deliverable.instructions` (a real, currently-unused schema field) on the
  deliverable card.
- **Decision 3 — full submission version history**: render every `SubmissionVersion`, not just
  `versions[0]`, each showing its own associated status and review feedback — while strictly
  preserving the existing `BRAND_SUBMISSION_INCLUDE` filtering (`submissions.service.ts:57-65`),
  so a Brand-facing render of this same history must never surface an Admin-only review round.
  **Flagged for confirmation before coding**: the exact linkage between a `SubmissionVersion` and
  the `SubmissionReview` row(s) that were made against it was not re-verified at the Prisma-schema
  level during this planning pass. If no direct field already ties a review to a specific version
  number, implementation must either pair them by existing timestamp ordering (confirm this is
  unambiguous) or — only if genuinely necessary — introduce a small additive field, which would
  itself need to be raised as a schema change before coding begins, not silently added.
- **C5**: disable/hide the Apply button once `applicationDeadline` has passed (the backend already
  returns 409; this closes the frontend gap).

**Exact files/services likely to change**:
- Backend: `backend/src/modules/campaigns/dashboards.service.ts`,
  `backend/src/modules/campaigns/campaigns.service.ts`, a new shared predicate (location TBD —
  likely `campaign-lifecycle.ts` or a new small module imported by both call sites),
  `backend/src/modules/campaigns/submissions.service.ts` (version/review pairing).
- Frontend: `src/pages/creator/creator-overview-page.tsx` (two stat tiles instead of one),
  `src/features/campaign-management/components/creator/creator-discovery-tab.tsx`,
  `src/features/campaign-management/components/creator/creator-deliverable-card.tsx`
  (instructions + full version history rendering), `src/pages/creator/creator-campaign-detail-page.tsx`.

**Backend dependencies**: the shared predicate must be written once and imported by both call
sites — not reimplemented per caller.

**Database/migration requirements**: none expected; **conditional** — only if the
version-to-review linkage genuinely requires a new field (see flag above), in which case this
must be re-raised explicitly before implementation, not assumed as part of this plan's approved
scope.

**Product decisions required**: none for the predicate or the dashboard split; the version/review
linkage question above is a confirm-before-coding item, not a blocking product decision.

**Security/privacy implications**: the version-history expansion is the one item in this phase
with real privacy stakes — it must not regress the Admin/Brand review-visibility separation that
was already fixed once (S4). This is the single most important thing to verify in this phase's
tests.

**Shared Brand/Admin regression risk**: must confirm during implementation that
`dashboards.service.ts` contains genuinely separate per-role functions (a `getCreatorDashboard()`
distinct from any Brand/Admin equivalent) before changing its creator-facing function — do not
assume this, verify it. The Brand's own submission-review UI, if it reuses any shared
version-rendering component, must be checked to ensure it still only receives the
Brand-filtered include.

**Backend tests**:
- A campaign with a passed deadline, or one the creator already applied to/joined, is excluded
  from both the dashboard count and the discovery list.
- A regression test confirming `My Applications`/`My Campaigns` endpoints are completely
  unaffected by the new predicate — same results before and after.
- Dashboard now returns two distinct counts (`SUBMITTED` vs. `BRAND_REVIEW`) instead of one.
- An application attempt past the deadline still returns 409 (regression guard on existing
  backend behavior).
- A Brand-facing fetch of a submission's version history still excludes Admin-only review rounds
  (regression test re-confirming S4's existing guarantee under the new, larger history payload).

**Frontend tests**: deliverable card renders `instructions` when present; renders all versions
with their own status/feedback, not just the latest; Apply button is absent/disabled past the
deadline; Dashboard renders two separate review-stage tiles.

**Browser tests**: apply flow at/after a deadline; submission history view with 2+ versions,
confirmed from both a Creator session and (separately) a Brand session to verify the privacy
boundary visually, not just via API response inspection.

**Acceptance criteria**: a creator never sees an unappliable campaign counted as "available"; My
Applications/My Campaigns show identical results to before this phase; the Dashboard shows which
review stage is actually responsible for a pending item; a creator can read deliverable
instructions and their complete submission history; no existing Admin/Brand privacy boundary
regresses; a creator cannot attempt to apply past a deadline from the UI.

---

### Phase 3 — Core workflow notifications (exactly 4 prioritized events)

**Objective**: close the most valuable slice of the notification gap, reusing the existing,
already-proven `createNotification`/`notifyAdmins` pattern, under three mandatory constraints:
correct recipient resolution, notification creation only after the triggering action has
successfully committed, and duplicate prevention.

**Includes — exactly these four events, no others**:
1. Application accepted/rejected → notify the creator.
2. Payment record created / payment status changed → notify the creator.
3. Social statistics approved/rejected → notify the creator.
4. Submission forwarded to Brand → notify the **creator** (today only the Brand is notified at
   this step; this adds the parallel creator-facing "your submission is now with the brand"
   notification without changing the existing Brand notification).

**Mandatory design constraints, verified per call site**:
- **Correct recipients**: every new call site resolves the recipient from an already-trusted,
  server-side-derived relation (`application.creatorProfile.userId`,
  `payment.creatorProfile.userId`, `socialAccount.creatorProfile.userId`,
  `submission.participant.creatorProfile.userId`) — never from client input, matching the existing
  pattern's own established discipline.
- **Post-commit ordering**: each `createNotification` call must fire only after its triggering
  `prisma` write (or `$transaction`) has already succeeded — matching the existing convention
  used by every one of the 13 current call sites (never inside the transaction, never before the
  write).
- **Duplicate prevention**: rather than building new idempotency infrastructure, each new call
  site must rely on the triggering action's own existing state-transition guard, each independently
  re-verified during this revision:
  - Application decision: `decideApplication()` already throws 409 if
    `application.status !== "PENDING"` (confirmed directly in
    `backend/src/modules/campaigns/applications.service.ts:81-83`) — an application can only ever
    be decided once, so its notification can only ever fire once.
  - Payment status change: `isValidPaymentStatusTransition()` already enforces a strict
    transition map with `PAID`/`FAILED` as terminal — re-entry is already blocked with 409.
  - Social-metrics review: already confirmed (by test) to reject reviewing the same submission
    twice (409).
  - Forward-to-brand: the existing admin-decision resolution map only allows this transition from
    a specific current status; attempting it again after the submission has already moved to
    `BRAND_REVIEW` must be confirmed to fail with 409 (consistent with the pattern above) before
    this call site is added — verify, don't assume.
- **Decision 6, firmly applied**: the application-decision notification body must **never**
  include the Admin's `reviewNote` text — this remains undecided and excluded, not pending.

**Exact files/services likely to change**:
- `backend/src/modules/campaigns/applications.service.ts`,
  `backend/src/modules/social/social.service.ts`,
  `backend/src/modules/payments/payments.service.ts`,
  `backend/src/modules/campaigns/submissions.service.ts`.

**Backend dependencies**: new `NotificationType` enum values (e.g. `APPLICATION_ACCEPTED`,
`APPLICATION_REJECTED`, `SOCIAL_METRICS_REVIEWED`, `PAYMENT_RECORD_CREATED`,
`PAYMENT_STATUS_CHANGED`, `SUBMISSION_FORWARDED`) — additive-only.

**Database/migration requirements**: yes — one hand-authored, additive-only migration adding the
new enum values, per this project's established convention. No existing data touched.

**Frontend dependencies**: none beyond Phase 1's already-completed `NotificationType` union sync.

**Product decisions required**: none — decision 6 already resolved this phase's one open question
by firmly excluding the review-note content.

**Security/privacy implications**: none new beyond the already-audited recipient-resolution
pattern; decision 6's exclusion is itself a privacy safeguard, now enforced by simply never
passing the note into the notification body.

**Shared Brand/Admin regression risk**: the additive enum migration must not rename or remove any
of the 9 existing values that Brand Billing and the Campaign/Submission review pipeline already
depend on — verify the migration is purely additive before it's applied.

**Backend tests**: one test per event (4 total) confirming the correct single recipient receives
the correct notification type with no `reviewNote` leakage, plus one test per event re-confirming
the underlying action still cannot be duplicated (reusing/extending the existing 409 tests rather
than writing new ones from scratch).

**Frontend tests**: none required (the bell/page already render generically).

**Browser tests**: trigger each of the 4 events once and confirm the bell badge updates within one
poll cycle; confirm no notification ever displays review-note text.

**Acceptance criteria**: a creator is notified for exactly these 4 events, each exactly once per
real occurrence, with the correct recipient and no leaked review-note content; no existing
notification type or recipient-resolution pattern is altered.

---

### Phase 4 — Reliability pass: error/retry states (reconciled file list, decision 11)

**Objective**: eliminate the "infinite loading on failure" pattern, corrected this revision to the
accurate, fully-reconciled list of affected surfaces.

**Includes — exactly seven files** (revision 1 undercounted this as "six locations" by treating
both notification surfaces as one item):
1. `src/pages/creator/creator-overview-page.tsx` (D5)
2. `src/pages/creator/creator-analytics-page.tsx` (A3)
3. `src/pages/creator/creator-earnings-page.tsx` (E7)
4. `src/pages/creator/creator-referrals-page.tsx` (R3)
5. `src/pages/creator/creator-wallet-page.tsx` (W6)
6. `src/features/notifications/components/notification-bell.tsx` (N4, bell surface)
7. `src/pages/notifications-page.tsx` (N4, full-page surface)

Each gets a `.catch()` on its primary data fetch plus a shared, reusable error/retry UI (extending
the existing `EmptyState` pattern rather than inventing a new primitive).

**Exact files/services likely to change**: the seven files above, plus one new/extended shared
component (`src/components/shared/empty-state.tsx` or a sibling `error-state.tsx` following the
same convention).

**Backend dependencies**: none.

**Database/migration requirements**: none.

**Sequencing note (not a hard blocker)**: this phase should run after Phase 2's edits to
`creator-overview-page.tsx` and Phase 3's (indirect) stability on the notification surfaces have
landed, to avoid unnecessary merge churn on the same files — not a dependency in the technical
sense, just a scheduling preference.

**Product decisions required**: none.

**Security/privacy implications**: none.

**Shared Brand/Admin regression risk**: none directly — if the new shared error-state component
lives in `components/shared/`, it becomes available to Brand/Admin pages too, which is a safe,
optional bonus, not a requirement of this phase.

**Backend tests**: none (frontend-only change).

**Frontend tests**: one test per file (7 total) confirming the error state renders on a rejected
fetch and that "Retry" re-triggers the fetch.

**Browser tests**: simulate a failed request (e.g. network throttling/offline) on each of the
seven surfaces.

**Acceptance criteria**: none of the seven listed surfaces can be left in an infinite loading
spinner after a failed request.

---

### Phase 5 — Remaining low-risk UX improvements (trimmed per decisions 5 and 9)

**Objective**: ship the small, independent UX fixes that carry no open product decision and were
not explicitly deferred by decisions 5 or 9.

**Includes**:
- **D3**: dashboard stat-tile navigation — extend `StatTile`'s props with an optional `href`,
  backward-compatible.
- **R2**: surface brand-referral credit on the Referrals page — extend `getOwnReferralInfo`'s
  select to include the creator's own `brandReferrals` relation.
- **P6**: wire the admin social-metrics panel's existing-but-unused `status` query param to a real
  filter control.
- **W5**: make the primary-wallet-deletion behavior explicit in copy (no auto-promotion logic is
  added — this phase is copy-only; auto-promotion itself was not approved in this round and is
  not included).
- **N2**: resolve notification deep links for `Invoice` and `PaymentSubmission` target types,
  alongside the existing `Campaign` case.
- **N5/N6**: keep the full Notifications page polling while open (reusing the bell's existing
  interval pattern); fix the page's stale header copy.

**Explicitly excluded from this phase per this revision's decisions**:
- No wallet-address-collision admin flag (decision 5 — deferred, not added "unless it can be
  added safely without unnecessary data exposure," which this plan does not attempt to resolve
  now).
- No social-account deletion (P3), no referral sharing link (R1), no payment-wallet selection
  (W3), no notification delete/dismiss (N3) — all decision 9.

**Exact files/services likely to change**: `src/features/tracking/components/stat-tile.tsx`,
`src/pages/creator/creator-overview-page.tsx`, `backend/src/modules/referrals/referrals.service.ts`,
`src/pages/creator/creator-referrals-page.tsx`,
`src/features/social/components/admin-social-metrics-panel.tsx`,
`src/features/finance/components/wallet-card.tsx`, `src/pages/notifications-page.tsx`,
`src/features/notifications/components/notification-bell.tsx`.

**Backend dependencies**: the `getOwnReferralInfo` query extension only.

**Database/migration requirements**: none.

**Product decisions required**: none — this phase deliberately only includes items with no open
decision and no decision-9 overlap.

**Security/privacy implications**: none — the brand-referral-credit addition only shows a creator
their own existing, already-admin-visible credit, never anyone else's.

**Shared Brand/Admin regression risk**: verify `StatTile` isn't also used, unmodified, by a
Brand/Admin dashboard in a way the new optional prop could visually disturb — confirm during
implementation, don't assume.

**Backend tests**: `getOwnReferralInfo` now includes brand-referral credit, still scoped to the
caller's own profile.

**Frontend tests**: stat tiles navigate when clickable; referral page renders brand credit; admin
panel filter actually filters.

**Browser tests**: click each dashboard tile; open the Notifications page and confirm it updates
without a manual refresh while a new notification arrives elsewhere in the same session.

**Acceptance criteria**: each item ships and is independently verifiable without touching any
deferred item from decisions 5 or 9.

---

### Phase 6 — Frontend test backfill & full-system regression pass

**Objective**: close the cross-cutting zero-frontend-test gap for everything touched in Phases
1–5, and perform one consolidated, full-role-isolation browser pass before calling this V1
improvement programme complete.

**Includes**: frontend tests for every Creator page/component modified above (this phase is the
backstop, not a replacement for the per-phase tests already specified); a full Playwright pass
across Creator/Brand/Admin role isolation at the project's four standard viewports (1440×900,
1280×720, 768px, 390×844), with console/network error checks.

**Exact files/services likely to change**: new `*.test.tsx` files across `src/pages/creator/` and
the Creator-facing subdirectories of
`src/features/{campaign-management,social,finance,notifications}/components/`.

**Backend dependencies**: none beyond what each prior phase already introduced.

**Database/migration requirements**: none.

**Product decisions required**: none.

**Shared Brand/Admin regression risk**: this phase exists specifically to catch any introduced by
Phases 1–5; its output is the risk-reduction, not a risk itself.

**Backend/frontend/browser tests**: this phase's entire content, as described above.

**Acceptance criteria**: every phase above has real automated test coverage; a full Playwright
pass confirms no cross-role leakage was introduced by any change in this plan, with results
reported honestly — code inspection, automated-test evidence, and actual browser verification
clearly distinguished, never one claimed as another.

---

## 4. Explicitly deferred findings and decisions (not approved scope)

**Deferred by explicit decision this revision** (decisions 5–9):
- Admin-visible wallet-address-collision flag (W2's remediation) — deferred per decision 5 until
  it can be designed without unnecessary data exposure; no phase includes it.
- Displaying the Admin's application `reviewNote` to creators (C12/PD11) — deferred per decision
  6; remains undecided, not merely unscheduled.
- Ordinary edit/delete for Creator Payment records (E4) — deferred per decision 7; any correction
  mechanism needs its own separate design, not a casual CRUD addition.
- Impact Card in its entirety (I1) — excluded per decision 8; no model, no public endpoint, no
  phase, not even as a future placeholder slot in this document's roadmap.
- Social-account deletion (P3), referral sharing links (R1), payment-wallet selection in the admin
  payment dialog (W3), notification delete/dismiss (N3) — deferred per decision 9; none are
  prerequisites for this programme and none appear in any phase above.

**Still an open product decision, not addressed by this revision's 11 decisions, and therefore
not brought into this programme**:
- PD3 — whether creators may reapply after rejection or withdrawal (would require relaxing
  `CampaignApplication`'s `@@unique([campaignId, creatorProfileId])` constraint).
- PD4 — how rejected submissions should be recovered (an Admin-only "reopen" action was this
  plan's prior recommendation, but it was never confirmed and is not scheduled here).

These two remain exactly where revision 1 left them: real, unresolved product questions with a
stated recommended default each, but **neither is part of this V1 improvement programme** unless
and until explicitly brought in, consistent with the instruction not to treat any unaddressed item
as approved scope.

**Already resolved as non-defects / no longer applicable (unchanged from revision 1, restated for
completeness)**: the dead `ADMIN_REVIEW` enum value, the already-fixed Admin/Brand review-privacy
separation, correct review-feedback role labeling, genuinely-live (not mocked) dashboard stats,
already-correct concurrent-duplicate-application handling, stale Phase-3-era schema doc comments,
and the already-honestly-documented absence of any referral commission.

---

## 5. Revised recommended implementation order

1. **Phase 1** — no dependencies, start immediately.
2. **Phase 2** — depends on Phase 1's `NotificationType` sync being irrelevant here but benefits
   from Phase 1 landing first for file-churn reasons; the version-history schema-linkage flag must
   be resolved before this phase's submission-history work begins.
3. **Phase 3** — depends on Phase 1's `NotificationType` frontend sync.
4. **Phase 4** — sequenced after Phases 2 and 3 for merge-churn reasons (not a hard technical
   dependency); otherwise independent.
5. **Phase 5** — independent; can run in parallel with Phase 4.
6. **Phase 6** — runs continuously alongside every phase above, with one final consolidated pass
   once Phases 1–5 are complete.

**Everything in Phases 1–6 can begin immediately** — none require a pending product decision, now
that decisions 1–11 have resolved every item that previously blocked a phase (PD9/Impact Card is
moot since Impact Card is excluded entirely; PD11/review-note is resolved as "no"). The only
confirm-before-coding item is the SubmissionVersion↔SubmissionReview linkage flagged in Phase 2,
which is a quick verification step, not a product decision.

**Nothing in this plan is blocked.** The two remaining open product questions (PD3, PD4) are not
part of this programme, so they block nothing here — they are simply out of scope until separately
raised.

---

## 6. Summary of working-tree verification

Before this revision was written, `git status --short` was re-captured and diffed against the
baseline saved at the start of the original planning task. The only difference was this document
itself (`docs/CREATOR_PORTAL_IMPLEMENTATION_PLAN.md`). No other file was added, removed, or
modified while producing this revision. No source code, schema, migration, test, or configuration
file has been touched.

---

*This remains a planning document. No implementation has begun. Awaiting explicit approval before
any phase above is started.*
