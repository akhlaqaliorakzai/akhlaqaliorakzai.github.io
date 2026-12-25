# Creator League — Platform-Wide Readiness Audit

**Date:** 2026-12-24
**Method:** Fresh, source-backed, read-only investigation of current repository state. Historical
docs (`ADMIN_PORTAL_FINAL_AUDIT_AND_READINESS_REPORT.md`, `REMAINING_PORTAL_LOADING_ERROR_AUDIT.md`,
`PLATFORM_ARCHITECTURE_AND_CROSS_PORTAL_WORKFLOW_GUIDE.md`, `ADMIN_PORTAL_PRODUCT_AND_TECHNICAL_KNOWLEDGE_GUIDE.md`)
were used as a starting reference and reconciled against current source, not copied. The task also
named `docs/CREATOR_PORTAL_PRODUCT_AND_TECHNICAL_KNOWLEDGE_GUIDE.md` — **this file does not exist**
in the current repository; the closest available substitute, `docs/CREATOR_PORTAL_AUDIT.md`, was
used instead where a Creator-portal historical reference was needed.

No application code, tests, schema, configuration, or dependencies were modified while producing
this report — the only output of this task is this document. Two full test-suite runs, two
typechecks, two lint passes, and two production builds (frontend + backend) were executed as
read-only verification; results are recorded verbatim in §10, including the one check that could
not be completed and why.

---

## 1. Executive summary

Creator League's authenticated portals (Admin, Brand, Creator) have just completed a 21-task,
single-session reliability pass (this conversation's Tasks 1–21) that found and fixed genuine
loading/error-handling defects across nearly every page and panel in all three portals — converting
"unhandled rejection → permanent stuck skeleton" into "distinguish 404 from transient failure →
retryable error state → preserve prior data on background-refresh failure," consistently, with test
coverage for each fix.

This fresh audit's job was to find what that pass **didn't** already cover, independently reconcile
every claim in the historical docs against current source, and give an honest, non-inflated
assessment. The result:

- **Zero P0 (critical) findings.**
- **Zero P1 (high) findings.**
- **Six P2 (medium) findings — all in one place: Admin Portal secondary panels that have a
  `.catch()` and a toast, but no retry/recovery affordance**, leaving a permanent skeleton on a
  transient initial-load failure with only a disappearing toast as feedback. This is a narrower,
  less severe variant of the exact bug class fixed in Tasks 1–21, newly surfaced by holding these
  six files to the same bar the rest of the platform was just held to.
- **Three P3 (low) findings** — one missing inline refresh-failure banner (cosmetic), one stale
  documentation reference (a page that no longer exists), and one toast-copy inconsistency on two
  public-site demo forms.
- **Every cross-portal financial/security workflow traced (campaign lifecycle, brand billing
  bookkeeping, payment verification, creator payouts, referral anti-loophole logic, session
  invalidation, evidence-file security, 404-vs-ownership anti-enumeration) is genuinely
  server-enforced**, not merely hidden in the UI — confirmed by direct backend tracing, not inferred
  from frontend behavior.
- **All nine previously-documented "V1 limitation" claims (no password reset/MFA, manual billing,
  unverified wallets, manual social metrics outside YouTube, polling-only notifications, no
  commission calculation, budget not linked to payments, dead `requirePermission()` code, manual
  payout records) remain true today** and are self-documented in the code's own comments — none were
  found to be mischaracterized, silently broken, or worse than previously described.
- **The one claim worth a closer look — that the public "Start a Campaign" form discards
  submissions while showing a false success message — is only partially true.** The submission data
  is genuinely discarded (confirmed exactly: the service function's only parameter is literally
  named `_payload` and is never read). But the persistent confirmation screen the user actually
  lands on explicitly states "this is a frontend demo, so no request was actually sent" — the only
  real gap is that the transient toast notification shown at the same moment doesn't carry that same
  disclosure. Not a deceptive pattern; a minor copy inconsistency.

**Overall assessment: the authenticated portals are in materially better shape than the historical
docs describe**, because four of those docs' own P2 findings (Admin Campaigns list/detail/edit,
Admin Social Metrics panel) were fixed in this conversation's Tasks 18–21 and are now closed. The
remaining gaps are narrow, well-understood, and follow an established, already-proven fix pattern.

---

## 2. Current platform architecture

Unchanged from `PLATFORM_ARCHITECTURE_AND_CROSS_PORTAL_WORKFLOW_GUIDE.md` and `CLAUDE.md`, confirmed
still accurate by this audit's investigation:

- **Frontend:** React + TypeScript + Vite. Public marketing site (`/`, `/projects`, `/creators`,
  `/tracking`, `/start-campaign`) is deliberately frontend-only/mock-data. Authenticated portals
  (`/app/creator/*`, `/app/brand/*`, `/app/admin/*`) are backed by a real Express + PostgreSQL +
  Prisma backend.
- **Backend:** Express + TypeScript + PostgreSQL + Prisma. Argon2id password hashing, server-side
  sessions (`express-session` + `connect-pg-simple`, not JWT, so a revoked/deactivated account's
  access can be cut off on its very next request), stateless HMAC double-submit CSRF.
- **Authorization model:** every sensitive backend route independently re-derives the actor's
  identity, role, and ownership scope from the session (`req.user`) — the frontend's `RouteGuard`
  is explicitly a UI convenience, never the actual security boundary. This was independently
  re-verified in this audit (see §9), not assumed.

---

## 3. Overall readiness assessment

| Dimension | Assessment |
|---|---|
| Core campaign workflow (Admin creates → Creator applies/submits → Admin/Brand reviews) | **Production-sound.** Server-enforced state machine, race-safe application decisions, correct brand-approval branching. |
| Financial bookkeeping (invoices, payment proof, verification) | **Production-sound, atomically correct.** One transaction creates the `IncomingPayment` and recomputes invoice status from a live sum — never an incremented or cached balance. |
| Loading/error reliability | **Materially improved this session; a few narrow gaps remain** (see §4, 6 P2 findings, all in Admin secondary panels). |
| Security/authorization | **No exploitable gap found** in any route, file, or workflow sampled in this audit. |
| Public marketing site | **Honest about its own limitations** — mock data is clearly a deliberate placeholder, not a hidden defect; one minor toast-copy inconsistency found. |
| Test coverage | **Extensive and passing** for everything investigated; one check (backend test suite) could not be executed in this sandbox (see §10). |

---

## 4. Admin Portal findings

### 4.1 Confirmed P2 findings — "catches the error, but can't recover from it"

All six files below share the identical root cause: the initial-load request has a `.catch()` (so
there is no unhandled promise rejection), but the catch only fires a toast — there is no
`hasError`/`isRetrying` state and no Retry action. On a transient initial-load failure, the
component is left on a **permanent skeleton** (or, in one case, nothing at all) with the only
feedback being a toast that disappears after a few seconds. The only recovery path is a full page
reload. This is a narrower variant of the exact bug class fixed in Tasks 1–21 (which additionally
had *no* `.catch()` at all) — these six files clear the lowest bar ("no unhandled rejection") but
not the bar the rest of the platform has now been held to ("a transient failure must be visibly
recoverable without a full reload").

| # | Component | File | Request | Gap |
|---|---|---|---|---|
| AD-1 | Admin Participants panel (campaign detail tab) | `src/features/campaign-management/components/admin/admin-participants-panel.tsx` | `adminCampaignsService.listParticipants(...)` | Toast-only, no retry state |
| AD-2 | Admin Applications panel (campaign detail tab) | `src/features/campaign-management/components/admin/admin-applications-panel.tsx` | `adminCampaignsService.listApplications(...)` | Toast-only, no retry state |
| AD-3 | Admin Submissions panel — **campaign-management variant** (campaign detail tab; distinct from the billing-evidence panel of the same base filename) | `src/features/campaign-management/components/admin/admin-submissions-panel.tsx` | `adminCampaignsService.listSubmissions(...)` | Toast-only, no retry state |
| AD-4 | Admin Bank Instructions panel | `src/features/billing/components/admin-bank-instructions-panel.tsx` | `adminBillingService.getBankInstructions(...)` (per-currency) | Worse than the others: on failure, renders **nothing at all** (`instructions === null ? null : ...`), not even a skeleton — visually indistinguishable from "still loading" or "no instructions configured" |
| AD-5 | Admin Referrals panel | `src/features/finance/components/admin-referrals-panel.tsx` | `adminReferralsService.list(...)` | Toast-only, no retry state |
| AD-6 | Admin Audit Log page | `src/pages/admin/admin-audit-log-page.tsx` | `adminAccountService.listAuditLog(...)` | Toast-only, no retry state |

- **Impact:** An admin hitting a transient network blip while opening a campaign's
  Participants/Applications/Submissions tab, configuring bank-transfer instructions (the data
  every Brand depends on to wire real money correctly), reviewing referral activity, or checking
  the audit log sees a stuck panel with no visible way to retry short of reloading the whole page.
- **Severity: P2** for all six — "important reliability gap with a workaround" (full page reload).
  AD-4 is the most operationally consequential since it's the admin-side configuration surface for
  real bank-transfer details, but still has a workaround and limited blast radius (one panel, not
  the whole portal).
- **Status:** Confirmed by direct source reading (fork investigation, cross-checked against the
  actual test files — e.g. `admin-participants-panel.test.tsx`'s existing test for this scenario
  only asserts the toast fired, never checks what's rendered, confirming the gap is genuinely
  untested, not just unfixed).
- **Reconciliation with prior docs:** `ADMIN_PORTAL_FINAL_AUDIT_AND_READINESS_REPORT.md` explicitly
  described AD-1/AD-2/AD-3/AD-5/AD-6 as acceptable ("has its own `.catch()` with a toast (no
  stuck-unhandled-rejection)") — a lower bar than this audit applies. This is a **newly surfaced
  finding**, not a previously-known-and-ignored one; the historical doc did not flag these six as
  defects.
- **Recommended next action:** Apply the identical `hasError`/`isRetrying`/`requestIdRef` +
  retryable `EmptyState` pattern already proven in this conversation's Tasks 1–21 (and already
  present, correctly, in the sibling `admin-deliverables-panel.tsx` — see 4.2) to all six files, in
  narrowly-scoped follow-up tasks, one file at a time, exactly as Tasks 10–12 and 18–21 did for
  their respective siblings.

### 4.2 Confirmed P3 finding

- **Admin Deliverables panel** (`src/features/campaign-management/components/admin/admin-deliverables-panel.tsx`)
  already has the full `hasError`/`isRetrying`/`requestIdRef` + retryable `EmptyState` pattern for
  its *initial* load (lines 20–48, 137–145) — confirmed correct. The one gap: a post-create refresh
  failure sets `hasError=true`, but the success-with-items render branch has no inline "couldn't
  refresh" banner to surface it (unlike the now-fixed Brand-side `brand-deliverables-panel.tsx`), so
  the failure is silently invisible once deliverables already exist on screen. **Severity: P3** —
  missing feedback only, no stuck state, no data loss, no misleading message.

### 4.3 Confirmed correct — no defect found

Re-verified directly (not merely inherited from prior docs): Admin Overview/dashboard, Admin
Creators list + detail page (including the "View payment history"/"View wallets" cross-links the
historical knowledge guide had incorrectly claimed were missing — confirmed present), Admin Brands
page (directory search/pagination + invitation create/revoke/expiry-on-read), Admin Billing page
shell, Admin Finance Overview panel, Admin Invoices panel, the **billing-variant**
`admin-submissions-panel.tsx` (`src/features/billing/components/`, distinct from AD-3 above), Admin
Billing Detail page, Admin Payments panel, Admin Wallets list, Admin account/password-change page.
**Four items from the historical "Admin Portal" audit table (Admin Campaigns list, Admin Campaign
Detail, Admin Campaign Edit, Admin Social Metrics panel) were the exact subjects of this
conversation's Tasks 18–21 and are now confirmed fixed and tested** — these are explicitly closed,
not merely re-asserted.

Backend correctness confirmed by direct tracing (not assumed from the frontend):
- Payment-verification transaction atomicity (`backend/src/modules/billing/payment-submissions.service.ts:172-255`) — see §8.
- Referral self-/mutual-loop/double-attribution prevention (`backend/src/modules/referrals/referrals.service.ts:60-110`) — see §8.
- Invitation expiry-on-read and revoke logic (`backend/src/modules/admin/invitations.service.ts:48-89`).
- Account-deactivation enforcement re-checked on every request, not just at login (`backend/src/middleware/require-auth.ts:37-40`).
- `requireAuth` + `requireRole("ADMIN")` genuinely applied server-side as router-level middleware on every admin route file sampled (not merely assumed from `RouteGuard`).
- `requirePermission()` confirmed genuinely unused dead code (zero call sites anywhere in the backend; `User.permissions` is never set by any admin UI either) — a deliberate, self-documented forward-compatibility stub for a future permission tier, not a security gap, since nothing currently depends on it to gate access.

---

## 5. Brand Portal findings

**Zero defects found of any severity.** Every area investigated in this audit's scope (the areas
not already covered by Tasks 1–3, 6–13) was confirmed correct by direct source reading:

- **Brand Billing list/overview page** (`src/pages/brand/brand-billing-page.tsx`) — independently
  re-verified the claim (made during this conversation's Task 8 investigation) that this page was
  already correctly hardened *before* this session's fixes began. Confirmed: independent
  `hasError`/`isRetrying`/`requestIdRef` state machines for the overview stats and the paginated
  invoice list, with correct "never loaded" vs. "loaded once, refresh failed" distinction.
- **Brand notifications** (bell + full page) — correct dual-mode error handling
  (`hasLoadedOnceRef`-based), and the `NOTIFICATIONS_CHANGED_EVENT` custom-event read-sync mechanism
  between the bell and the full notifications page is genuinely wired, not just documented.
- **Brand navigation/role isolation** — `BRAND_NAV_GROUPS` contains exactly the correct nav items
  with no admin/creator leakage.
- **`BrandReviewControls`** (submit-for-review/withdraw-review actions) — safe, standard
  action-with-toast pattern, no stuck states.
- **Payment evidence upload file-type verification** — confirmed the backend genuinely sniffs real
  file-content magic bytes (`backend/src/utils/file-signature.ts`) rather than trusting the
  client's declared MIME type or filename, and the *sniffed* type (never the client-declared one)
  is what gets persisted.
- **Brand data isolation** — every handler across `brand-campaigns.routes.ts` and
  `brand-billing.routes.ts` resolves `brandId` exclusively via `getOwnBrandProfileIdOrThrow(req.user!.id)`
  — confirmed zero handlers read a brand identifier from `req.params`/`req.body` for authorization
  purposes.
- **Brand's non-applicability to the onboarding gate** — confirmed doubly protected: the backend
  only ever computes a non-null `onboardingComplete` when a `creatorProfile` exists (never for
  Brand), and `RouteGuard`'s redirect condition is additionally gated on `role === "creator"`, so
  even a hypothetical backend bug couldn't make this redirect fire for a Brand session.

---

## 6. Creator Portal findings

**Zero defects found, one P3 documentation-accuracy note.** Every area investigated was confirmed
correct:

- **Creator Earnings, Referrals, Wallet, Analytics pages** — all independently re-verified to have
  the full `hasError`/`isRetrying`/`requestIdRef` (and, for Referrals, the `hasLoadedOnceRef`
  dual-mode) pattern already correctly in place.
- **Referral redemption backend logic** (`backend/src/modules/referrals/referrals.service.ts:60-101`) —
  blocks self-referral, blocks the mutual-loop case, and handles a concurrent double-redeem race
  via the DB-unique-constraint + `P2002` catch, converting it to a clean 409 rather than a 500.
- **Creator wallets** — confirmed no private-key/seed-phrase field exists anywhere, no component
  ever renders a false "verified" badge, and backend wallet mutations are correctly
  ownership-scoped via `getOwnWalletOrThrow(walletId, creatorProfileId)`.
- **YouTube-only API verification is server-enforced, not just a hidden frontend button** —
  `syncSocialMetricsFromApi` independently throws `HttpError(400, ...)` for any platform other than
  `"YOUTUBE"` (`backend/src/modules/social/social.service.ts:184-186`).
- **Onboarding frontend/backend parity** — the `OnboardingBanner`'s missing-field check and the
  backend's `computeOnboardingComplete` are confirmed to use the exact same two conditions
  (country/region + an X profile), and both backend call sites use one shared implementation — no
  risk of the two independently drifting apart.
- **Notification routing** — `resolveNotificationRoute` is correctly role-aware; Creator-specific
  notification types are correctly scoped and never produce a broken route.
- **Creator backend data isolation** — confirmed across campaign and wallet routes: every handler
  resolves `creatorProfileId` via `getOwnCreatorProfileIdOrThrow(req.user!.id)`, never from a
  client-supplied value.

### P3 finding: stale "Creator Impact Card" documentation reference

- **File(s):** None — this is an absence finding. Exhaustively searched `src/pages/creator/` (full
  directory: analytics, campaign-detail, campaigns, earnings, overview, profile, referrals,
  wallet — no impact-card file exists) and grepped the entire frontend tree for "impact" (zero
  matches).
- **Confirmed behavior:** `CLAUDE.md` describes "an Impact Card placeholder" for the Creator
  portal. This page does not exist anywhere in current source.
- **Impact:** Purely a documentation-accuracy issue — there is no broken or half-built page for a
  user to actually encounter, since the page simply doesn't exist (and isn't routed to from
  anywhere).
- **Severity: P3** — documentation inaccuracy only, not a product defect.
- **Recommended next action:** Update `CLAUDE.md` (and any other doc referencing an Impact Card
  page) to remove the stale reference, or confirm with the team whether removing the page was
  intentional and undocumented.

---

## 7. Public Website findings

**No production defects (P0–P2). Two P3 copy-consistency findings, both the same root cause.**

### Definitive verdict on the "Start a Campaign discards submissions while showing false success" claim: PARTIALLY TRUE

- **File(s):** `src/services/campaign-intake.service.ts:21-27`, `src/features/campaigns/components/campaign-intake-form.tsx:16-26`, `src/features/campaigns/components/brand-intake-form.tsx:25-33`
- **Confirmed behavior:** `campaignIntakeService.submit(_payload)` does nothing but
  `await simulateLatency(700)` and returns a client-generated random reference ID
  (`CL-BRD-${4 random digits}`). The parameter is literally named `_payload` — never read, never
  persisted, never sent anywhere. **However**, the confirmation screen shown immediately after
  submission explicitly states: *"this is a frontend demo, so no request was actually sent."* This
  is the primary, persistent UI the user lands on and reads.
- **The one real gap:** the toast fired at the same moment ("Request sent... Your team will
  receive a lineup proposal shortly") does **not** carry that same disclosure — read in isolation
  (e.g. if a user doesn't look at the confirmation card before it scrolls out of view), the toast
  alone implies a real submission.
- **Impact:** A user who only glances at the transient toast before it auto-dismisses could briefly
  believe their request was sent for real; anyone who reads the confirmation card — the dominant,
  persistent UI — is told the truth immediately, in the same interaction.
- **Severity: P3** — a minor copy inconsistency, not a deceptive pattern, because the primary UI
  discloses the truth before the user could act on a false belief.
- **Status:** Confirmed — exact source traced, verdict is definitive, not inferred.
- **The identical pattern and identical P3 finding exists on the Project Application dialog**
  (`src/services/applications.service.ts:16-23`, `src/features/projects/components/project-application-dialog.tsx:36-48,68-78`)
  — same no-op submit, same honest confirmation-screen disclosure, same undisclosed toast.
- **Recommended next action:** Reword both toasts to also disclose demo status, for consistency
  with their own confirmation screens. Low priority, cosmetic.

### Everything else — confirmed correct / deliberate, not a defect

- **Mock-data architecture** (Home, Projects, Creators, Tracking) — confirmed exclusively sourced
  from static `src/data/*` arrays via `simulateLatency()`, with real loading skeletons. Grepped
  every public page/section file for `fetch(`/`apiClient`/`axios`/`XMLHttpRequest` — zero matches;
  no unexpected real network calls anywhere on the public site.
- **Creators/Tracking pages' isolation from the real authenticated system** — confirmed zero links
  from the public mock pages into `/app/*`, and no shared state, so there is no confusing overlap
  with the real Phase 5 admin creator directory or the real campaign-tracking data.
- **Pricing/FAQ routing discipline** — confirmed these exist only as homepage section IDs in
  `HOME_SECTIONS`, never as standalone routes.
- **Navigation hygiene** — grepped the entire frontend tree for hardcoded `href="#..."` anchors —
  zero matches; all section navigation genuinely goes through the centralized `useSectionNav()`
  hook, as the architectural rule requires.
- **Public form validation** — both demo forms use real Zod schemas with meaningful constraints
  (email/URL format, min-length strings, enum-constrained fields) and reject garbage input even
  though the underlying submission is a no-op.

---

## 8. Cross-portal workflows and data integrity

All traced directly through backend source — not inferred from frontend behavior, per this
audit's explicit requirement.

### 8.1 Campaign lifecycle state machine

- **File(s):** `backend/src/modules/campaigns/campaign-lifecycle.ts:14-25`, `campaigns.service.ts:102-116`, `submission-lifecycle.ts`, `applications.service.ts:71-150`
- **Confirmed:** Status transitions (`DRAFT→ACTIVE→PAUSED/COMPLETED→ARCHIVED`) are enforced via an
  explicit `ALLOWED_TRANSITIONS` map checked server-side, returning 409 on an invalid move,
  independent of anything the frontend hides. Only the Admin router can call
  `changeCampaignStatus` — Brand cannot directly change status. Application decisions
  (`decideApplication`) are race-safe: the `status: "PENDING"` check is part of the `updateMany`
  WHERE clause itself (not a prior read-then-write), so a concurrent double-decide can affect at
  most one row. Creator-facing application reads use an explicit `select` (never `include`),
  preventing `reviewNote`/`reviewedByUserId` from ever leaking to the applicant. Submission review
  follows a similarly explicit state machine gating which decisions ADMIN vs. BRAND can make,
  branching correctly on `campaign.requiresBrandApproval`.
- **Status:** Confirmed, no defect.

### 8.2 Brand billing bookkeeping transaction

- **File(s):** `backend/src/modules/billing/payment-submissions.service.ts:172-255`
- **Confirmed:** `verifySubmission` runs inside a single `prisma.$transaction`: creates the
  `IncomingPayment` row, marks the submission VERIFIED, then recomputes the invoice's status from
  a **fresh aggregate sum** of every verified `IncomingPayment` against that invoice — never an
  incremented running balance, so there's no drift risk from a missed update. A concurrent
  double-verify hits `IncomingPayment`'s unique constraint on `submissionId` and is converted to a
  clean 409, not a double-counted payment. Partial payments and multiple submissions per invoice
  are first-class, not edge cases bolted on.
- **Status:** Confirmed, no defect. This directly matches the documented design and the historical
  docs' own claim about this mechanism — independently re-verified, not just re-asserted.

### 8.3 Creator payout records — confirmed genuinely non-transactional (no money movement)

- **File(s):** `backend/prisma/schema.prisma:866-886` (`Payment` model), `backend/src/modules/payments/payment-lifecycle.ts`
- **Confirmed:** `Payment.transactionHash` is explicitly documented in its own schema comment as
  "never a signal that a transfer was actually broadcast on-chain by this app." No payment-gateway
  integration exists anywhere in this module. The status lifecycle
  (`PENDING→PROCESSING→PAID/FAILED`) is a generic, self-documented bookkeeping-only state machine.
- **Status:** Confirmed deliberate limitation, not a defect — see §12.

### 8.4 Referral anti-loophole logic

- **File(s):** `backend/src/modules/referrals/referrals.service.ts:60-110`, `backend/prisma/schema.prisma:806-814`
- **Confirmed:** Self-referral blocked by an explicit identity check. Mutual-loop (A refers B, B
  tries to refer A back) blocked by an explicit reverse-relationship lookup. Double-attribution
  blocked by a genuine DB-level `@unique` constraint on `referredCreatorId`, not just an
  application-level check — the schema's own comment calls this out as "the actual constraint that
  makes 'referred at most once, ever' a database guarantee." A concurrent double-redeem race hits
  `P2002` and is converted to a clean 409.
- **Status:** Confirmed, no defect.

### 8.5 Security/authorization depth-check

Sampled across 5 distinct backend routes (admin campaigns, brand campaigns, creator campaigns,
billing evidence streaming, wallets) plus a dedicated check of evidence-file handling and session
invalidation:

- Every sampled route resolves the actor's identity/role/ownership from `req.user` (populated by
  `requireAuth` from the session) — none trust a client-supplied ID for an authorization decision.
- `getOwnWalletOrThrow` and `streamEvidenceForBrand` both return an identical 404 (never 403)
  whether a resource doesn't exist or belongs to someone else — the same deliberate
  anti-enumeration pattern confirmed consistently across the backend.
- Evidence files: `sniffEvidenceFileType` checks real leading magic bytes against JPEG/PNG/PDF
  signatures — never trusts client `Content-Type` or filename. Served with
  `Content-Disposition: attachment` (never `inline`) and `X-Content-Type-Options: nosniff`. A
  Brand's `brandId` is checked against the invoice's owning brand before any evidence byte is
  streamed.
- `requireAuth` loads the user fresh from the DB on **every** request and checks `isActive`,
  immediately 401-ing and clearing the session if false — account deactivation takes effect on the
  very next request, not merely at next login.
- `changePassword` runs the password update and a `session.deleteMany` (every *other* session,
  scoped by `userId`, excluding the current session) inside one transaction — every other active
  session is invalidated atomically with the password change itself.
- **Status:** Confirmed, no defect, across every item sampled. (Sample of 5 routes plus the
  evidence/session mechanisms — not an exhaustive scan of every backend route; see §14.)

---

## 9. Security and privacy assessment

No new security or privacy concern was found anywhere in this audit. Every mechanism the project's
own `docs/SECURITY_AND_PRIVACY.md` claims to have in place was independently spot-checked against
current source in §8.5 and confirmed accurate:

- Server-side role/ownership re-derivation on every sampled route (never trusting the frontend).
- Anti-enumeration (404, not 403, on ownership mismatch) applied consistently.
- Magic-byte file-content sniffing for evidence uploads, never trusting client-declared type.
- `Content-Disposition: attachment` + `nosniff` on evidence streaming.
- Session-store-backed (not JWT) auth, so deactivation and password changes genuinely cut off
  access immediately rather than waiting for a token to expire.
- CSRF protection (stateless HMAC double-submit, `timingSafeEqual` comparison — re-confirmed
  present and unchanged from the historical docs' own citation).

---

## 10. Testing and verification results

All run fresh during this audit task. Nothing was modified.

### Frontend

| Check | Result |
|---|---|
| `npx vitest run` (full suite) | **919/919 tests passed**, 68 test files |
| `npx tsc -b --noEmit` | **Clean** — zero errors |
| `npx eslint .` | **0 errors, 3 pre-existing warnings** (unrelated `react-fast-refresh` warnings on `auth-provider.tsx`, `theme-provider.tsx`, `button.tsx` — these files export both components and constants/hooks, a pre-existing, cosmetic pattern unrelated to this audit) |
| `npm run build` | **Succeeded** — production bundle built cleanly (one pre-existing >500kB chunk-size advisory, unrelated to correctness) |

### Backend

| Check | Result |
|---|---|
| `npx tsc -b --noEmit` | **Clean** — zero errors |
| `npx eslint .` | **Clean** — zero errors, zero warnings |
| `npm run build` (`tsc -b tsconfig.build.json`) | **Succeeded** |
| `npm run test` (full Supertest suite against a real Postgres test DB) | **Could not be run.** The backend test suite requires a live PostgreSQL connection at `postgresql://postgres:postgres@localhost:5432/creator_league_test` (per `backend/.env.test`). Port 5432 is reachable at the TCP level but the connection resets immediately, and the actual test run hangs indefinitely with no further output. This matches a sandbox-specific constraint already documented in `CLAUDE.md`'s own "Known limitations" section (the same Application Control restriction noted there for Playwright's Chromium download). **This is a documented environment limitation, not a claim that the backend tests fail** — they were not executed, and no result should be inferred either way. The backend's own test suite (234 tests, per `CLAUDE.md`) was not re-run as part of this audit. |

---

## 11. Confirmed findings summary table

| ID | Portal | Area | File(s) | Severity | Status |
|---|---|---|---|---|---|
| AD-1 | Admin | Participants panel (campaign detail tab) | `admin-participants-panel.tsx` | P2 | Confirmed |
| AD-2 | Admin | Applications panel (campaign detail tab) | `admin-applications-panel.tsx` | P2 | Confirmed |
| AD-3 | Admin | Submissions panel, campaign-management variant | `features/campaign-management/components/admin/admin-submissions-panel.tsx` | P2 | Confirmed |
| AD-4 | Admin | Bank Instructions panel | `admin-bank-instructions-panel.tsx` | P2 | Confirmed |
| AD-5 | Admin | Referrals panel | `admin-referrals-panel.tsx` | P2 | Confirmed |
| AD-6 | Admin | Audit Log page | `admin-audit-log-page.tsx` | P2 | Confirmed |
| AD-7 | Admin | Deliverables panel — missing refresh-failure banner | `admin-deliverables-panel.tsx` | P3 | Confirmed |
| CR-1 | Creator | Stale "Impact Card" doc reference (no such page exists) | `CLAUDE.md` (doc only) | P3 | Confirmed |
| PUB-1 | Public | Start-a-Campaign toast doesn't disclose demo status | `brand-intake-form.tsx` | P3 | Confirmed |
| PUB-2 | Public | Project-application toast doesn't disclose demo status | `project-application-dialog.tsx` | P3 | Confirmed |

**Totals: P0 = 0, P1 = 0, P2 = 6, P3 = 4.**

No findings in the Brand Portal, no findings in cross-portal workflows, no findings in security, no
findings in financial bookkeeping logic.

---

## 12. Deliberate V1 limitations and pending client decisions

All nine previously-documented limitations were individually re-verified against current source in
this audit and **remain true today**, each self-documented in the code's own comments (not a
silently-undocumented gap):

1. **No self-serve password reset or MFA** exists for any role. Confirmed — zero matches for any
   reset-password/forgot-password/TOTP/MFA route anywhere in the codebase. Recorded as an open
   product question (`docs/OPEN_CLIENT_QUESTIONS.md`), not silently missing.
2. **`requirePermission()` is defined, fully implemented, but has zero call sites anywhere in the
   backend**, and no admin UI exists to set a non-default `User.permissions` value. Confirmed dead
   code — a deliberate forward-compatibility stub for a possible future "support-only admin" tier,
   not an exploitable gap, since nothing currently relies on it to restrict access.
3. **Manual bank-transfer billing is the only payment-collection method** — confirmed no
   payment-gateway integration exists anywhere in `backend/src/modules/billing/`.
4. **Manual creator payout records never trigger an actual transfer** — confirmed (§8.3).
5. **Wallet addresses are never verified** — the `Wallet.verificationStatus` enum includes
   `VERIFIED`, but confirmed **no code path anywhere ever sets it**; the service's own doc comment
   explicitly cites the undecided verification method as the reason. The frontend badge can
   currently only ever render UNVERIFIED, honestly.
6. **Social metrics are manual/self-reported everywhere except YouTube** — confirmed
   server-enforced (§6), not merely a hidden frontend restriction.
7. **In-app notifications are polling-only** (45-second interval) — confirmed zero email or push
   integration anywhere in the codebase.
8. **No commission or revenue-split calculation exists anywhere** — confirmed; every relevant file
   and the schema itself explicitly documents this as a deferred decision
   (`docs/OPEN_CLIENT_QUESTIONS.md` §19-23), not a silently-missing feature.
9. **`Campaign.budgetAmount` is informational only**, never automatically linked to or used to
   calculate actual creator payments — confirmed by an explicit search of
   `backend/src/modules/payments/` finding zero references to it.

None of the nine were found to be mischaracterized, silently broken, or worse than previously
described. All nine remain legitimate, intentional, self-documented V1 scope boundaries — not
defects to be added to the findings table above.

---

## 13. Recommended prioritized roadmap

1. **Fix the six Admin Portal P2 findings (§4.1)** — apply the exact, already-proven
   `hasError`/`isRetrying`/`requestIdRef` + retryable `EmptyState` pattern used throughout Tasks
   1–21, one file at a time, starting with AD-4 (Bank Instructions panel — the most operationally
   consequential, since it's the configuration surface for real bank-transfer details) and AD-3/
   AD-2/AD-1 (the three campaign-detail secondary panels, matching the exact pattern already fixed
   for their Brand-side siblings in Tasks 10–12), then AD-5 and AD-6.
2. **Fix the AD-7 (Admin Deliverables) missing refresh-failure banner** — trivial, cosmetic,
   lowest priority of the reliability items.
3. **Reword the two public-site demo-form toasts (PUB-1, PUB-2)** to disclose demo status,
   matching their own confirmation screens — cosmetic, no urgency.
4. **Update the stale "Creator Impact Card" reference (CR-1)** in `CLAUDE.md` or confirm its
   removal was intentional — documentation-only, no urgency.
5. **No P0/P1 items exist**, so nothing in this list is blocking for a production readiness
   decision on its own merits. The six P2 items are real but narrow in blast radius (one panel
   each) and all share one proven fix recipe, making them a fast, low-risk follow-up batch.

---

## 14. Areas not independently verified in this audit

Stated plainly, per this task's own instruction not to claim unverified behavior:

- **The backend's 234-test Supertest suite was not executed** in this audit (environment
  constraint — see §10). Its last-known state (from `CLAUDE.md`'s own documentation, not
  re-verified here) is "passing," but this audit cannot independently confirm that claim today.
- **Backend route authorization was sampled (5 routes + evidence/session mechanisms), not
  exhaustively scanned across every route in every module.** The sample was chosen to cover each
  portal and the highest-sensitivity surface (evidence streaming); it is a strong signal, not
  exhaustive proof that zero authorization gaps exist anywhere in the backend.
- **Notifications (bell, full page) were verified in the Brand Portal fork's scope** (dual-mode
  error handling, cross-sync event) but were not separately re-derived line-by-line for every
  portal's specific notification-type routing beyond the Creator-portal fork's check of
  `resolveNotificationRoute`.
- **No browser-based/visual verification was performed** — this audit, like the prior Admin final
  audit, is a source-level and automated-test-level investigation. No interactive click-through
  testing in a real browser was done (consistent with this sandboxed environment's documented
  inability to launch a Chromium browser).
- **Database content/row-level data was not inspected** — all financial-bookkeeping and
  authorization claims were verified by reading the service/route logic that would enforce them,
  not by querying a live database (which was also unreachable in this environment, per §10).
