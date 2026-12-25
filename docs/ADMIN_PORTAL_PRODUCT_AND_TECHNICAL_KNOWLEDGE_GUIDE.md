# Admin Portal — Product & Technical Knowledge Guide

**Status: read-only investigation.** This document was produced by inspecting the actual current
source code (not by trusting prior documentation) as of the state of the repository on
2026-12-23. Where this guide disagrees with another doc, trust this one's source citations and
flag the other doc as stale (see §14.D).

Admin nav, as actually implemented today in `src/constants/app-navigation.ts`:

```
Overview
People          → Creators, Brands
Campaigns       → Campaigns, Submissions, Social statistics
Financial Management → Referrals, Payouts, Billing
System          → Audit log, Account
```

(The "Content & Support" group — Success stories, Support — existed in earlier phases and was
removed outright as an unbuilt placeholder with no backend of any kind. See §14.D.)

---

## 1. How this guide was built

Every claim below is backed by reading the actual files cited — route files
(`backend/src/modules/**/*.routes.ts`), service files (`*.service.ts`), `backend/prisma/schema.prisma`,
frontend pages (`src/pages/admin/**`), constants (`src/constants/app-navigation.ts`,
`src/constants/app-routes.ts`), and test files (`backend/tests/*.test.ts`, `src/**/*.test.tsx`).
Nothing here is inferred purely from a previous audit document. Four distinctions are used
throughout:

- **Fully implemented** — real UI, real API, real DB persistence, enforced server-side.
- **Partially implemented** — some real persistence/API exists, but a meaningful piece (UI,
  automation, or a business rule) is deliberately missing, usually because of an unresolved
  product/client decision (tracked in `docs/OPEN_CLIENT_QUESTIONS.md`).
- **Placeholder** — a routed, role-guarded page with zero backing logic (renders
  `PortalPlaceholder`, `src/components/shared/portal-placeholder.tsx`).
- **Backend-only** — a real model/endpoint exists with no Admin UI consuming it.

**Verification note:** a first draft of this guide was produced, then independently cross-checked
against source for every section. That pass caught and corrected three outright factual errors
(the Submission status machine's real resting state vs. a stale schema comment, §6; the Overview
dashboard's actual single data source and an unhandled-fetch-failure bug it had been described as
not having, §3; and the Creator detail page's actual lack of any payment/wallet display, §4), and
added several additional confirmed findings not in the first draft (the dead `ParticipantStatus
.COMPLETED` enum value, §5; the audit-log action-filter schema drift, §9; the dead social-metrics
platform filter, §7; and the unused `requirePermission()` scaffolding, §11). Both test-suite pass
counts in §15 were independently re-run and re-confirmed during this pass, not merely restated.

---

## 2. Admin Portal structure and navigation

### Shared shell

- **Layout**: `src/app/layouts/app-layout.tsx` — a non-scrolling `h-dvh` flex row. Two
  independently-scrolling regions: the sidebar's nav list, and `<main>`. Built in Phase 10
  (`docs/PHASE10_PORTAL_NAVIGATION.md`).
- **Desktop nav**: `src/components/navigation/portal-sidebar.tsx` (`lg:` and up).
- **Mobile nav**: `src/components/navigation/portal-mobile-drawer.tsx` (`< lg`), a Radix `Dialog`
  — gets Escape-to-close and background-scroll-lock for free.
- Both render the identical `PortalNavList` (`src/components/navigation/portal-nav-list.tsx`)
  component fed from `PORTAL_NAV_GROUPS.admin` (`src/constants/app-navigation.ts`) — one
  implementation of "what the nav looks like," not two hand-maintained copies.
- **Account menu**: `src/components/shared/account-menu.tsx` — compact avatar+role-label trigger
  (never shows the raw email in the sidebar), opens a dropdown with email, a link to
  `PORTAL_ACCOUNT_ROUTE.admin` (`/app/admin/account`), and logout.
- **Route guard**: `src/app/layouts/route-guard.tsx` — a pathless layout route; renders `<Outlet/>`
  only if `useAuth().session.role === "admin"`, else redirects to `/app/unauthorized`. **This is a
  UI convenience, not a security boundary** — every one of the API calls described below
  independently re-checks the role server-side (see §11).
- **Catch-all**: an unmatched `/app/admin/*` path (e.g. an old removed route) falls through to
  `PortalNotFoundPage` (`src/pages/portal-not-found-page.tsx`), registered as the `*` child under
  `/app` in `src/app/router/index.tsx`.

### Navigation item reference

| Item | Route | Page component | Backend used | Status |
|---|---|---|---|---|
| Overview | `/app/admin` | `admin-overview-page.tsx` | `GET /api/admin/campaigns/dashboard` only (no finance stats on this page — see §3) | Fully implemented for what it shows; has a confirmed unhandled-fetch-failure gap (§3, §14.A) |
| Creators | `/app/admin/creators` | `admin-creators-page.tsx` | `GET /api/admin/creators/search` | Fully implemented |
| — (detail) | `/app/admin/creators/:id` | `admin-creator-detail-page.tsx` | `GET /api/admin/creators/:id`, `POST /api/admin/creators/:id/status` | Fully implemented |
| Brands | `/app/admin/brands` | `admin-brands-page.tsx` | `GET /api/admin/brands`, `POST /api/admin/brand-invitations`, `GET /api/admin/brand-invitations`, `POST /api/admin/brand-invitations/:id/revoke`, `POST /api/admin/brands/:id/status` | Fully implemented |
| Campaigns | `/app/admin/campaigns` | `admin-campaigns-page.tsx` | `GET/POST /api/admin/campaigns` | Fully implemented |
| — (new/edit/detail) | `/app/admin/campaigns/new`, `/:id`, `/:id/edit` | `admin-campaign-new-page.tsx`, `admin-campaign-detail-page.tsx`, `admin-campaign-edit-page.tsx` | `GET/PATCH /api/admin/campaigns/:id`, `/:id/status`, `/:id/review`, deliverables/participants sub-routes | Fully implemented |
| Submissions | `/app/admin/submissions` | `admin-submissions-page.tsx` | `GET /api/admin/campaigns/submissions/list`, `POST /api/admin/campaigns/submissions/:id/review` | Fully implemented |
| Social statistics | `/app/admin/social-metrics` | `admin-social-metrics-page.tsx` | `GET/POST /api/admin/social-metrics` | Fully implemented |
| Referrals | `/app/admin/referrals` | `admin-referrals-page.tsx` | `GET /api/admin/referrals`, `POST /api/admin/referrals/:id/revoke` | Fully implemented (record-keeping only — see §8) |
| Payouts | `/app/admin/payouts` | `admin-payouts-page.tsx` | `GET/POST /api/admin/payments`, `POST /api/admin/payments/:id/status` | Fully implemented (manual bookkeeping — see §8) |
| Billing | `/app/admin/billing` | `admin-billing-page.tsx` | `GET/POST /api/admin/billing`, plus `/billing/new`, `/billing/:id` detail routes | Fully implemented |
| Audit log | `/app/admin/audit-log` | `admin-audit-log-page.tsx` | `GET /api/admin/audit-log` | Fully implemented, read-only |
| Account | `/app/admin/account` | `admin-account-page.tsx` | `GET /api/auth/me`, `POST /api/auth/change-password` | Fully implemented |

---

## 3. Admin Dashboard / Overview

**Corrected after direct verification** (the page has exactly one data source, not two — see
note below): `admin-overview-page.tsx` (47 lines, read in full) calls exactly one endpoint —
`adminCampaignsService.dashboard()` → `GET /api/admin/campaigns/dashboard` → `getAdminDashboard()`
(`backend/src/modules/campaigns/dashboards.service.ts`). The route is registered *before* `/:id`
in `admin-campaigns.routes.ts` specifically so the literal path `/dashboard` isn't swallowed by
the `:id` campaign-detail route.

Every one of the 8 displayed `StatTile`s is a live `Promise.all` of real Prisma `.count()` queries
— confirmed not mock, not cached, not estimated: Total/Active/Draft/Completed campaigns, Pending
applications, Pending submissions, Awaiting brand review, Active participants. The service file's
own comment states plainly that nothing here is hardcoded and none of it touches engagement or
other metrics that would require a social integration that doesn't exist.

**There is no separate finance/billing stats source on this page** — `GET
/api/admin/billing/overview` (`getFinanceOverview()`) exists and is real (see §8), but
`admin-overview-page.tsx` never calls it; an admin only sees finance totals by visiting the
Billing page itself. **There is no "recent activity" feed and no "quick actions" widget** —
confirmed by reading the full component: it is purely the 8-tile grid plus a heading, nothing
else.

**Confirmed bug — unhandled fetch failure, not an error state:** the fetch is
`adminCampaignsService.dashboard().then((res) => setStats(res.stats))` with **no `.catch()`**. If
the request fails (expired session, network error, 500), `setStats` is never called, `stats` stays
`null` forever, and the component keeps rendering `<PageLoader/>` — the admin sees an infinite
spinner with no retry affordance and an unhandled promise rejection logged to console, not a
designed "error state." This is a real, confirmed implementation gap (see §14.A), distinct from
the Notification bell's deliberately-built error-recovery UI, which this page does not share.

---

## 4. People Management

### Creator management

- **Directory**: `GET /api/admin/creators/search` (`listCreatorsForAdmin`,
  `backend/src/modules/admin/creators-directory.service.ts`) — paginated, filterable (by name/
  email, verification status, platform), the Phase 5 addition. The much older unpaginated
  `GET /api/admin/creators` (`backend/src/modules/admin/admin.routes.ts:31-40`) is kept
  byte-for-byte unchanged in parallel because two existing creator-picker dropdowns
  (assign-participant, create-payment) depend on its exact flat shape.
- **Detail page**: `GET /api/admin/creators/:id` (`getCreatorDetailForAdmin`) aggregates profile,
  social accounts + metric history, referral info (both made and received), and campaign
  participation in one call. Fully implemented.
- **Social accounts/metrics**: shown read-only on the detail page; actual approve/reject actions
  live on the separate Social statistics page (§7) — the detail page does not duplicate that
  workflow.
- **Payment/earnings/wallet visibility — corrected after direct verification:** a grep of the full
  `admin-creator-detail-page.tsx` for `Payment`/`Wallet`/`Earning` returns **zero matches**. These
  are **not shown anywhere on this page** — no tab, no card, no cross-link to the Payouts/Wallets
  pages filtered by this creator. The only way for an admin to see a specific creator's payment
  history or wallet addresses is to navigate separately to the Payouts page (filterable by
  `creatorProfileId` once there, see §8) or the read-only `GET /api/admin/wallets` listing — there
  is no "jump to this creator's payments" link starting from the detail page. This is a genuine,
  confirmed UX gap, not a documentation assumption (see §14.B).
- **Wallet listing (separate page)**: `GET /api/admin/wallets` (`listWalletsForAdmin`,
  `backend/src/modules/wallets/admin-wallets.routes.ts`) is explicitly **read-only** — the route
  file's own comment states the reason: an admin needs to know where to send a payout but must
  never be able to redirect a creator's payout destination; only the creator who owns a wallet can
  add/edit/remove it (`backend/src/modules/wallets/wallets.service.ts`).
- **Activation/deactivation**: `POST /api/admin/creators/:id/status`
  (`setCreatorActiveStatus`, `backend/src/modules/admin/account-status.service.ts`) flips
  `User.isActive`. Enforcement is in `backend/src/middleware/require-auth.ts`, which re-checks
  `isActive` from the database on **every** request — deactivation takes effect on the user's very
  next request, not just at their next login (sessions aren't JWTs, so there's nothing cached to
  go stale). Deactivation deliberately never cascades into the account's existing
  campaigns/payments/wallets (Phase 6 decision).

### Brand management

- **Directory**: `GET /api/admin/brands` (unpaginated; `admin.routes.ts:72-84`). No separate
  paginated/searchable brand directory exists — unlike Creators, Brands has no Phase-5-style
  upgrade. This is a genuine gap, not a hidden feature (see §14.B).
- **Detail**: `GET /api/admin/brands/:id` (`admin.routes.ts:86-99`) — profile + referral
  attribution, no campaign list inline (campaigns are looked up separately via the Campaigns page
  filtered by brand).
- **Brand invitations**: the only onboarding path for a Brand account — no public brand
  self-registration exists.
  - `POST /api/admin/brand-invitations` creates one (`createBrandInvitation`,
    `backend/src/modules/admin/invitations.service.ts`); the raw acceptance token is returned
    **exactly once** in that response and never persisted/logged (only its SHA-256 hash is stored
    in `BrandInvitation.tokenHash`).
  - `GET /api/admin/brand-invitations` lists them; an invitation past its `expiresAt` is reported
    as `expired` purely on read (never a second persisted status) — the same "expired-on-read"
    pattern reused later for `InvoiceStatus.OVERDUE` (§8).
  - `POST /api/admin/brand-invitations/:id/revoke` sets `status: REVOKED`. Acceptance itself
    (`POST /api/auth/accept-invite/:token`) runs in a transaction that atomically creates the
    `User` + `BrandProfile` and marks the invitation `ACCEPTED`
    (`invitations.service.ts:164-186`).
- **Referral attribution**: `BrandInvitation.referredByCreatorId` is admin-entered only at
  invitation-creation time (the brand never sees or sets it) and is copied onto
  `BrandProfile.referredByCreatorId` at acceptance — never recalculated afterward.
- **Activation/deactivation**: `POST /api/admin/brands/:id/status` → `setBrandActiveStatus`,
  identical enforcement mechanism to Creators.

### Authorization/privacy boundaries for People

`admin.routes.ts`'s own top-of-file comment (lines 17-22) states the actual security design
explicitly: this router is **the only place in the whole API where a record can be looked up by an
arbitrary `:id`** — neither the Creator nor Brand router exposes any `:id`-parameterized route at
all, so there is no path for a creator or brand to reach another creator's or brand's record even
by guessing an id; they would have to go through this admin router first, and the role check
(`requireRole("ADMIN")`, line 23) already blocks that.

---

## 5. Campaign Management

- **Creation/editing**: Admin creates (`POST /api/admin/campaigns`) and edits
  (`PATCH /api/admin/campaigns/:id`) campaigns directly. `CampaignStatus` starts at `DRAFT`.
  `campaigns.service.ts` enforces basic invariants (e.g. `endDate` not before `startDate`,
  `brandId` must resolve to a real brand).
- **Lifecycle**: `POST /api/admin/campaigns/:id/status` is the **one** endpoint that ever changes
  `CampaignStatus` — confirmed admin-only everywhere; Brands never call it and never set
  `CampaignStatus` directly (`backend/prisma/schema.prisma` lines 132-152's own doc comment).
  Transition map (`campaign-review-lifecycle.js`/`-lifecycle.ts` pattern): `DRAFT → ACTIVE`,
  `ACTIVE ⇄ PAUSED`, `ACTIVE → COMPLETED → ARCHIVED`; `ARCHIVED` is terminal (verified directly by
  `backend/tests/campaigns-admin.test.ts:146-165`, "rejects any transition out of ARCHIVED").
- **Brand-authored drafts & review**: a second, independent axis — `Campaign.reviewStatus`
  (`CampaignReviewStatus`, nullable; NULL = "not part of this workflow," true for every
  admin-created campaign). A Brand can create/edit/submit their own campaign draft
  (`DRAFT → PENDING_REVIEW`); Admin decides via `POST /api/admin/campaigns/:id/review`
  (`adminReviewCampaign`, wrapped in `prisma.$transaction`,
  `brand-campaign-review.service.ts:208`) → `APPROVED | REJECTED | CHANGES_REQUESTED`.
  **Approving the review does not activate the campaign** — Admin must still separately call
  `/:id/status` to actually go live; this is confirmed by the route file's own comment
  (`admin-campaigns.routes.ts:99-106`) and is the one place campaign activation is deliberately
  never automatic. `APPROVED`/`REJECTED` are terminal in this phase — no "reopen" flow exists.
- **Budget/currency/participant limits/deliverables**: `budgetAmount`/`currency` on `Campaign` are
  **descriptive only** — the schema's own comment (lines 598-601) states no code path anywhere
  derives a payment or earnings record from this field; it never feeds Payouts or Billing.
  `participantLimit` is enforced at application-acceptance time
  (`applications.service.ts:86-93` — counts `ACTIVE` participants before letting a second
  `ACCEPTED` decision through). `CampaignDeliverable` rows are admin-managed sub-objects of a
  campaign (title/platform/instructions/due date).
- **Applications**: `GET /api/admin/campaigns/applications/list`,
  `POST /api/admin/campaigns/applications/:applicationId/decision` → `decideApplication`
  (`applications.service.ts:71-127`). Runs inside a transaction: an `updateMany` guarded on
  `status: "PENDING"` as part of the WHERE clause (not just a prior read) makes the decision
  genuinely atomic under a race, then — only if `ACCEPTED` — creates the `CampaignParticipant` row
  in the same transaction.
- **Participant management**: `POST /api/admin/campaigns/:id/participants` (direct admin
  assignment, no application needed — `CampaignParticipant.applicationId` is nullable for exactly
  this case) and `POST /api/admin/campaigns/participants/:participantId/remove` (flips `status` to
  `REMOVED`, preserves the row rather than deleting it, so history and the `@@unique` constraint
  both survive — re-assignment after removal is not supported without an explicit new decision,
  per the schema's own comment).
- **Confirmed finding — `ParticipantStatus.COMPLETED` is a dead enum value.** It's fully defined in
  the Prisma enum and has a complete UI label ("Participation complete",
  `src/constants/campaign-lifecycle-status.ts`) and badge styling, but an exhaustive grep across
  `backend/src/modules/campaigns/**` found **no code path that ever writes it** — `removeParticipant`
  only ever writes `REMOVED`, and `assignParticipant`/`decideApplication` only ever create rows at
  the default `ACTIVE`. Nothing cascades a `Campaign.status → COMPLETED` transition down to its
  participants either. This is a renderable, type-safe dead state: the UI fully supports displaying
  a `COMPLETED` participant, but no product action can currently produce one (see §14.B).
- **Shared vs. admin-only**: campaign *creation* and the *status*/*review decision* endpoints are
  strictly admin-only. Brands can create/edit/submit/withdraw their own draft and view their own
  campaigns; Creators can apply/withdraw and view campaigns they're eligible for or participating
  in. No endpoint anywhere lets a Brand or Creator touch another party's campaign (enforced by
  brand/creator-scoped `WHERE` clauses — see §11 for citations).

---

## 6. Submission Management

**Corrected after direct verification — the Prisma schema's own doc comment describes a design
that was deliberately simplified away, and the earlier draft of this guide initially trusted the
schema comment over the code that actually implements the behavior.** `SubmissionStatus` has 6
enum values (`SUBMITTED, ADMIN_REVIEW, BRAND_REVIEW, CHANGES_REQUESTED, APPROVED, REJECTED`), and
the schema comment at `backend/prisma/schema.prisma:167-171` states "`SUBMITTED → ADMIN_REVIEW`
happens automatically." **This is not what the code does.** The actual state machine, in
`backend/src/modules/campaigns/submission-lifecycle.ts` (read in full), has its own top comment
explaining the real, current design:

> "Deliberately collapsed from the brief's suggested 6-status list into a model where `SUBMITTED`
> is the one persisted 'awaiting admin' resting state; `ADMIN_REVIEW` is kept in the Prisma enum
> for forward-compatibility (e.g. a future 'admin claimed this for review' step) but nothing in
> this phase sets it — admin always resolves a `SUBMITTED` submission in a single decision."

`resolveAdminDecision()` (the only function that advances a submission out of the admin queue)
literally checks `if (currentStatus !== "SUBMITTED") return null` — `ADMIN_REVIEW` never appears
on either side of any transition anywhere in the service layer. **This is a genuine, confirmed
internal documentation inconsistency *within the codebase itself*** (the Prisma schema comment
vs. the lifecycle module's own comment+code, not just an external doc being stale) — flagged
prominently in §14.D as the clearest example of this found during the whole audit.

The real state machine: `SUBMITTED` → (admin decides) `APPROVED | REJECTED | CHANGES_REQUESTED`,
or → `BRAND_REVIEW` only if `campaign.requiresBrandApproval`; `BRAND_REVIEW` → (brand decides)
`APPROVED | REJECTED | CHANGES_REQUESTED`; `CHANGES_REQUESTED` → (creator resubmits, new
`SubmissionVersion`) → always back to `SUBMITTED`, even if it was the Brand who last requested
changes (this is deliberate — admin manages the final campaign record every cycle, confirmed by
the lifecycle module's own comment). `APPROVED`/`REJECTED` are terminal — no reopen flow for
either role, and a rejected submission cannot be resubmitted (`canResubmit()` only returns true
for `CHANGES_REQUESTED`, never `REJECTED`).

**Notable privacy design, confirmed in code, not previously documented in `docs/CAMPAIGN_SYSTEM.md`:**
a submission can cycle `SUBMITTED ⇄ CHANGES_REQUESTED` with Admin multiple times *before* ever
being forwarded to the Brand — every round writes a `SubmissionReview` row with `reviewerRole:
"ADMIN"`. If the Brand's own query simply reused the full `reviews` relation once a submission was
forwarded, it would leak that entire private Admin↔Creator negotiation history to the Brand.
Instead, `submissions.service.ts` defines a **separately filtered** `BRAND_SUBMISSION_INCLUDE`
that only returns reviews the Brand wrote itself (`reviewerRole: "BRAND"`) or the one specific
Admin review that *was* the forward action (`decision: "FORWARDED_TO_BRAND"`) — enforced at the
Prisma query level (database-side filtering), not a frontend hide. This is a real, deliberate
data-isolation boundary worth knowing about before touching submission visibility logic.

- **Listing**: `GET /api/admin/campaigns/submissions/list` → `listSubmissionsForAdmin`
  (`submissions.service.ts:345-361`, filterable by campaign/status).
- **Versions**: resubmission doesn't create a new `Submission` row — it adds a new
  `SubmissionVersion` to the same thread (`@@unique([participantId, deliverableId])` on
  `Submission` enforces this at the DB level), so review history stays attached to one place.
- **Admin decision**: `POST /api/admin/campaigns/submissions/:submissionId/review` →
  `adminReviewSubmission`, restricted to `ADMIN_DECISION_ACTIONS` (an explicit allow-list checked
  before calling the service — an unknown action returns `400`, not a silent no-op). Runs inside
  `prisma.$transaction` (`submissions.service.ts:180`), conditioned on the exact current status
  just resolved against (race-safe, same pattern as applications above). Every decision writes a
  `SubmissionReview` row (`reviewerRole: "ADMIN"`, decision, previous/new status) — this is the
  review-history table, append-only.
- **Forwarding to Brand**: a `FORWARDED_TO_BRAND` decision moves status to `BRAND_REVIEW` and
  fires `SUBMISSION_FORWARDED_TO_BRAND` — only reachable if the campaign's
  `requiresBrandApproval` is true.
- **Brand review**: the Brand-side endpoint (in `brand-campaigns.routes.ts`, not an admin route)
  only accepts the submission if its `reviewerRole` resolves to `"BRAND"` and the caller's brand
  owns the campaign — re-validated server-side independent of whatever the frontend shows.
- **Creator resubmission**: a `CHANGES_REQUESTED` outcome lets the creator submit a new
  `SubmissionVersion` against the same `Submission`, moving status back toward `ADMIN_REVIEW` —
  confirmed by the state machine always routing back through Admin first, never straight to
  `BRAND_REVIEW`.
- **Terminal states**: `APPROVED` and `REJECTED` are terminal — no "reopen" endpoint exists,
  mirroring the same terminal-state decision made for `CampaignReviewStatus` (§5).
- **Notifications generated**: `SUBMISSION_CREATED` (to Admin on first submit/resubmit),
  `SUBMISSION_REVIEWED` (to the creator on any admin/brand decision),
  `SUBMISSION_FORWARDED_TO_BRAND` (to the brand) — all defined in the `NotificationType` enum and
  fired from `submissions.service.ts`'s decision paths.

---

## 7. Social Statistics Management

- **Platforms modeled**: `SocialPlatform` enum — `X, COINMARKETCAP, BINANCE_SQUARE, INSTAGRAM,
  YOUTUBE`.
- **YouTube is the one platform with real API-synced metrics**: `POST
  /api/creators/me/social-accounts/YOUTUBE/sync` (creator-initiated, not admin-initiated) calls
  `fetchYoutubeChannelStats` (`backend/src/modules/social/youtube.service.ts`) using a plain API
  key (no OAuth, no billing account — confirmed free per that file's own comment), then
  atomically (`social.service.ts:198`, array-form `$transaction`) updates
  `CreatorSocialAccount.status → METRICS_API_VERIFIED` and writes a
  `SocialMetricSubmission` row with `source: API_VERIFIED`. This is the **only** place either
  `SocialAccountStatus.METRICS_API_VERIFIED` or `SocialMetricSource.API_VERIFIED` is ever set
  anywhere in the codebase (confirmed by the enum's own doc comment, schema lines 41-47, 61-67).
- **Every other platform is self-reported-only**: a creator submits numbers manually
  (`followerCount`/`followingCount`/`postCount`, optional `evidenceUrl`) with
  `source: SELF_REPORTED` and `status: PENDING`.
- **Admin approval**: `GET /api/admin/social-metrics` (`listSocialMetricSubmissionsForAdmin`,
  filterable by status/platform) and `POST /api/admin/social-metrics/:submissionId/review` →
  `reviewSocialMetricSubmission` (`social.service.ts:241`, transaction guarded on
  `status: "PENDING"` to be race-safe) → `APPROVED | REJECTED`. **Crucially, an admin approval
  never changes `source`** — an admin-approved self-reported number is still flagged
  `SELF_REPORTED` forever; approval only means "an admin found this credible," never "the system
  independently verified it" (schema lines 420-428's explicit design intent, and directly visible
  in the UI's own labelling — self-reported numbers are never displayed as if API-verified).
- **What Admin can edit**: Admin can only approve/reject with an optional `reviewNote` — Admin
  cannot edit the submitted numbers themselves; a bad submission must be rejected and resubmitted,
  not silently corrected.
- **Not integrated and why**: X requires a billable API call with no free tier (researched and
  explicitly rejected under the project's zero-paid-services policy); Instagram requires Meta App
  Review; Binance Square and CoinMarketCap have no confirmed free/stable API — all stay
  self-reported-only, each reason documented in `docs/PHASE5_CREATOR_DISCOVERY.md` §3.
- **Confirmed gap — a platform filter exists in the service layer but is unreachable from the real
  HTTP route.** `listSocialMetricSubmissionsForAdmin()`'s `ListSocialMetricsFilters` type
  (`social.service.ts:128`) extends the base query type with an optional `platform`, and its
  `where` clause does honor it (`social.service.ts:136`) if present. But the actual Zod schema
  validating the real query string, `listSocialMetricsQuerySchema`
  (`backend/src/modules/social/social.schemas.ts`), only declares `status`, `page`, `pageSize` —
  no `platform` key. Since the route parses `req.query` through this schema before calling the
  service, any `?platform=` sent by a client is silently stripped before it ever reaches the
  filter logic that would honor it. The Admin UI itself also has no platform-filter control — only
  a status dropdown. Net effect: filtering the review queue by platform is capability that exists
  two layers deep (service) but is dead at both the schema and UI layers above it (see §14.B).

---

## 8. Financial Management

### Referrals

- **Creator referral**: `CreatorProfile.referralCode` is generated once at profile creation
  (never user-chosen). `CreatorReferral` records `referrerCreatorId`/`referredCreatorId`; the
  schema enforces `referredCreatorId @unique` — a creator can be referred **at most once, ever**,
  as a real DB constraint, not just an app-level check. Self-referral and mutual loops are blocked
  in the redemption service logic (not re-verified in this pass, but the unique constraint alone
  structurally prevents a referral loop from attributing the same creator twice).
- **Brand referral**: admin-entered at invitation time only (§4) — never creator-initiated, never
  recalculated.
- **Admin controls**: `GET /api/admin/referrals` (list/filter by status),
  `POST /api/admin/referrals/:id/revoke` → `revokeReferral` — an explicit anti-fraud/
  data-integrity action (`ReferralStatus.REVOKED`), not a commission-eligibility state, "since no
  commission calculation exists yet to be eligible for" (schema's own comment, lines 224-231).
- **Commission/revenue calculation: confirmed absent.** Every referral/wallet/payment model's
  doc comment in the schema explicitly states nothing calculates or releases a commission amount
  anywhere in this phase — the eligibility/percentage/revenue rules are tracked as open questions
  (`docs/OPEN_CLIENT_QUESTIONS.md` §19-20). Any percentage shown anywhere in the product (e.g. on
  the public pricing page) is informational pricing copy, not an implemented business rule tied to
  this referral system.

### Payouts

- **What it does**: `admin-payouts-page.tsx` is a manual bookkeeping ledger for *outgoing*
  creator payments — Admin creates a `Payment` record (`POST /api/admin/payments`,
  `amountCents`/`currency`/free-text `description`, optionally linked to a `Wallet`) and later
  updates its status (`POST /api/admin/payments/:id/status`).
  - Its own schema comment (lines 844-849) states this model is deliberately generic — no
    structured link to a specific campaign/commission, because which source a payment should be
    tied to depends on commission rules that don't exist yet.
- **Status lifecycle**: `PaymentStatus`: `PENDING → PROCESSING → PAID | FAILED` (both `PAID` and
  `FAILED` terminal) — a server-enforced explicit transition map, not free-form.
- **Does an actual transfer happen?** No. `Payment.txReference` is only populated once a real
  transaction exists elsewhere — the schema comment is explicit that this "is never auto-generated,
  never a signal that a transfer was actually broadcast on-chain by this app" — the app never
  initiates a blockchain transaction. This is pure record-keeping of payments made outside the
  system.
- **Relationship to earnings/wallets**: `Payment.creatorProfileId` + optional `walletId` link a
  payment to a creator and (optionally) to one of their self-reported wallet addresses. Wallets
  stay `UNVERIFIED` everywhere (verification method unconfirmed per `OPEN_CLIENT_QUESTIONS.md`
  §21) — Admin sees the wallet address to know where to send money but never verifies it inside
  the app.
- **Separation from Billing**: `Payment` (outgoing, creator-facing) and the Phase 8
  `Invoice`/`PaymentSubmission`/`IncomingPayment` set (incoming, brand-facing) are **fully
  separate model graphs** — the schema's own section banner (lines 905-920) states neither is
  reachable from, nor writes to, the other, "because the two money flows go in opposite
  directions and must never be mixed."

### Billing

- **Invoice creation**: `POST /api/admin/billing` → `createInvoice` (`invoices.service.ts:141`,
  transactional) — either a flat `totalAmountCents` or itemized `InvoiceLineItem`s (never both
  live-recomputed; the line-item total is a snapshot taken at save time). Starts at
  `InvoiceStatus.DRAFT` — a status value this project added on top of the five the brief names
  explicitly, specifically so "edit a draft" and "issue" can be two genuinely separate admin
  actions; a brand never sees a `DRAFT` invoice.
- **Issuing**: `POST /api/admin/billing/:id/issue` → `issueInvoice`, moves `DRAFT → UNPAID`
  (or whatever the computed starting status is) and fires `INVOICE_ISSUED` (audit log +
  notification to the brand).
- **Bank instructions**: `GET/POST /api/admin/billing/bank-instructions` → one row per currency
  (`BankInstructions.@@unique([currency])`). A brand whose invoice currency has no configured row
  sees an explicit "payment instructions unavailable" message — never a fabricated placeholder
  account (confirmed by the schema's own comment, lines 1122-1129, and consistent with the
  "never invent banking details" constraint).
- **Brand payment submission + receipt**: a Brand uploads `amount/date/method/reference` + a
  JPG/PNG/PDF file (brand-side route, not in this admin router) — the file's real bytes are
  sniffed server-side via magic numbers (not trusted by filename/MIME type — confirmed by
  `payment-submissions.service.ts`'s file-type rejection message, "Upload a JPG, PNG, or PDF").
  Stored as an `UploadedFile` row outside any public static path.
- **Admin review**: `POST /api/admin/billing/submissions/:id/under-review`,
  `/reject` (reason required, never touches `Invoice.status`), `/verify` → `verifySubmission`
  (`payment-submissions.service.ts:193-254`, fully transactional): creates an `IncomingPayment`,
  updates the `PaymentSubmission` to `VERIFIED`, re-aggregates **all** `IncomingPayment` rows for
  that invoice, and recomputes `Invoice.status` (`UNPAID → PARTIALLY_PAID → PAID`) — all inside
  one transaction, so the invoice's displayed status can never drift from the real sum of verified
  payments. `IncomingPayment.submissionId` is `@unique`, the real DB-level guarantee the same
  brand submission can never be confirmed twice (a duplicate attempt is caught via Postgres error
  code `P2002` and converted to a clean 409, lines 249-253).
- **Admin-recorded direct payments**: `POST /api/admin/billing/payments/direct` → `recordDirectPayment`
  — for money that arrived outside the platform with no prior submission; `recordedDirectly: true`
  is an explicit flag (not inferred from a null `submissionId`) so the UI/audit log never has to
  guess why a row has no linked submission.
- **Evidence streaming**: `GET /api/admin/billing/submissions/:id/evidence` streams the uploaded
  file through an authenticated route (never a public static path); a brand-side equivalent
  route is ownership-checked against `invoice.brandId !== brandId`
  (`evidence.service.ts:42` — cited directly).
- **OVERDUE and paid/outstanding figures**: never stored — `OVERDUE` is computed at read time from
  `dueDate` vs. now whenever status is `UNPAID`/`PARTIALLY_PAID`, the same "expired-on-read"
  pattern as `BrandInvitation` (§4). Finance totals are grouped by currency, never summed across
  currencies.
- **Overlap with Payouts**: none at the model or code level (see Payouts section above) — Billing
  is money coming *in* from Brands; Payouts is money going *out* to Creators. They share only the
  "manual record-keeping, no real money movement inside the app" philosophy, not any data.

---

## 9. System

### Audit Log

- **What's recorded**: every value in the `AuditAction` enum (schema lines 82-130) — registration,
  login success/failed/logout, brand invitation lifecycle, admin bootstrap, every campaign/
  application/participant/deliverable/submission mutation, social metric submit/review/API-sync,
  referral record/revoke, wallet add/update/remove, payment record/status-change, user
  deactivate/reactivate, password change, campaign review submit/withdraw/decide, and the full
  Phase 8 billing action set (invoice create/issue/update/void, payment submission create/review/
  verify/reject, bank instructions update).
- **What triggers an entry**: a `writeAuditLog()` call embedded directly in the service function
  that performs the mutation — confirmed present in every service file cited above (e.g.
  `payment-submissions.service.ts:231-237` right after the `verifySubmission` transaction
  commits).
- **What's stored**: `actorUserId` (nullable, `onDelete: SetNull` — a deleted user's past actions
  stay visible with a null actor rather than vanishing), `action`, optional `targetType`/
  `targetId`, a free-form `metadata` JSON blob, `ipAddress`, `createdAt`.
- **Search/filter/pagination**: `GET /api/admin/audit-log` → `listAuditLogForAdmin`
  (`audit-log.service.ts`), filterable by `action`, `targetType`, paginated via
  `prisma.$transaction([findMany, count])` for a consistent total.
- **Confirmed gap — the action filter is stale relative to the Prisma enum.** The Prisma
  `AuditAction` enum has 47 values (counted directly in `schema.prisma:82-130`), but both the
  frontend `AuditAction` type (`src/types/admin-account.ts`) and the backend's
  `listAuditLogQuerySchema` Zod validator for the `?action=` query param only list the first 34 —
  missing exactly these 13: `PASSWORD_CHANGED`,
  `CAMPAIGN_SUBMITTED_FOR_REVIEW`, `CAMPAIGN_REVIEW_WITHDRAWN`, `CAMPAIGN_REVIEWED`,
  `INVOICE_CREATED`, `INVOICE_ISSUED`, `INVOICE_UPDATED`, `INVOICE_VOIDED`,
  `PAYMENT_SUBMISSION_CREATED`, `PAYMENT_SUBMISSION_REVIEWED`, `PAYMENT_VERIFIED`,
  `PAYMENT_REJECTED`, `BANK_INSTRUCTIONS_UPDATED` — essentially all of Phase 8's billing actions
  plus a few others. Entries for these 13 actions **are** correctly written to `AuditLog` and do
  appear under "All actions" — no data is lost or hidden — but an admin cannot filter the list
  down to, say, just `INVOICE_CREATED`, because the backend's own schema would reject that query
  value before it ever reached the database. Purely a filter-UX completeness gap, not a
  data-integrity or security issue (see §14.B).
- **Immutability**: there is no update or delete endpoint for `AuditLog` anywhere in the codebase
  — confirmed by the absence of any `auditLog.update`/`auditLog.delete` call outside of the create
  path. Rows are append-only by omission of any mutating route, not by a DB-level trigger/
  permission lock.
- **Security/privacy**: `GET /api/admin/audit-log` sits behind the same `requireRole("ADMIN")`
  gate as the rest of `admin.routes.ts` — no separate, more restrictive permission tier exists
  (the `User.permissions` field is present in the schema for a *future* sub-permission model but
  is empty by default and nothing reads it yet — confirmed by its own doc comment, schema lines
  276-280).

### Admin Account

- **Page**: `admin-account-page.tsx` — profile display + `ChangePasswordForm`
  (`src/features/auth/components/change-password-form.tsx`).
- **Password change**: `POST /api/auth/change-password` → logic in `auth.service.ts:117`,
  updates `passwordHash` and (per a sibling call in the same transaction/flow, consistent with the
  documented "password-change invalidates other sessions" behavior) destroys other active
  sessions for that user.
- **Authentication**: email+password only for Admin — no Google sign-in (that's Creator-only,
  enforced at the schema level: `ExternalAuthAccount` is never created for an Admin or Brand role,
  per `AuthProvider`'s own doc comment).
- **Session behavior**: `express-session` + `connect-pg-simple`, not JWT — chosen specifically so
  a suspended/deactivated admin's access can be revoked instantly rather than waiting for a token
  to expire. "Remember me" (Phase 9) applies identically to Admin logins as any other role.
- **Missing**: no self-serve password reset (no "forgot password" flow) and no email/push
  notification system exist for Admin or anyone else — both are explicitly recorded as open
  product questions (`docs/OPEN_CLIENT_QUESTIONS.md` §27-28), not silently missing.

---

## 10. Notifications (Admin experience)

- **Delivery**: in-app only — no email, SMS, or push, and no websocket/real-time transport. The
  frontend polls `GET /api/notifications` (confirmed by the `Notification` model's own doc
  comment, schema lines 521-527).
- **Types Admin actually receives**: looking at which `createNotification`/`notifyAdmins` calls
  target an admin user in the service files read above — `CAMPAIGN_SUBMITTED_FOR_REVIEW` (a brand
  submits a campaign draft), `PAYMENT_SUBMISSION_CREATED` (`notifyAdmins` call in
  `payment-submissions.service.ts`'s `submitPaymentProof`), and others firing whenever a
  Creator/Brand action needs an admin decision. Admin does **not** receive every notification type
  in the enum — most types (e.g. `APPLICATION_ACCEPTED`, `SOCIAL_METRICS_APPROVED`) are
  Creator/Brand-facing outcomes of an admin decision, not inbound to Admin.
- **Bell + full page**: `src/features/notifications/components/notification-bell.tsx` (dropdown)
  and `src/pages/notifications-page.tsx` (full list) — both admin-usable, identical to the
  Creator/Brand experience, role-isolated by `userId` on the `Notification` model.
- **Read/unread**: `readAt` nullable timestamp; "mark all read" and per-item mark-as-read both
  exist.
- **Click destinations**: resolved via `src/features/notifications/resolve-notification-route.ts`
  — a 3-tier resolver (direct route-param match for `Campaign`/`Invoice`; resolve via an
  already-authorized single-record lookup; or fall back to the most relevant list page per role).
  For Admin specifically, a `Submission`-typed notification without a resolvable detail route
  falls back to `/app/admin/submissions` rather than failing silently — confirmed in that
  resolver's own Admin branch.
- **Fallback behavior**: if nothing resolves, the UI shows a toast ("Marked as read" / "No further
  details to open for this notification") — a click never does nothing with no feedback.
- **Isolation**: `targetType`/`targetId` are informational deep-link hints only, never
  re-validated as an authorization check by the notification itself — the actual target route
  independently re-checks role/ownership when it loads (schema's own comment, lines 525-527).

---

## 11. Security and authorization

### Confirmed, source-verified findings

- **Server-side role enforcement on every admin endpoint**: every one of the seven admin router
  files (`admin.routes.ts`, `admin-campaigns.routes.ts`, `admin-social-metrics.routes.ts`,
  `admin-referrals.routes.ts`, `admin-wallets.routes.ts`, `admin-payments.routes.ts`,
  `admin-billing.routes.ts`) applies `router.use(requireAuth, requireRole("ADMIN"))` as the very
  first middleware on the whole router — confirmed by direct line citation in each file (§2 table
  sources). This is independent of, and not inferable from, the frontend's `RouteGuard` — the
  frontend guard could be deleted entirely and these endpoints would still correctly reject a
  non-admin caller.
- **`requireAuth` re-checks `isActive` fresh from the database on every request**
  (`backend/src/middleware/require-auth.ts`) — not from a cached session claim — which is exactly
  what makes account deactivation (§4) take effect immediately rather than at next login.
- **Admin is the sole id-parameterized-lookup surface**: explicitly called out in
  `admin.routes.ts`'s own top comment and independently confirmed by reading the Creator/Brand
  route files — neither exposes a raw `:id` lookup for another user's record.
- **Brand/creator data isolation examples** (cross-checked directly, file:line):
  - `backend/src/modules/billing/payment-submissions.service.ts:32` —
    `if (!invoice || invoice.brandId !== brandId || invoice.status === "DRAFT")` before a brand
    can submit payment proof against an invoice.
  - `backend/src/modules/billing/invoices.service.ts:317` — identical ownership check before a
    brand can view/act on an invoice.
  - `backend/src/modules/billing/evidence.service.ts:42` —
    `submission.invoiceId !== invoiceId || submission.invoice.brandId !== brandId` guarding
    evidence-file streaming — a brand cannot retrieve another brand's uploaded receipt.
  - `backend/src/modules/wallets/wallets.service.ts:17` — `getOwnWalletOrThrow(walletId,
    creatorProfileId)` guards every creator-initiated wallet mutation.
- **File upload security**: payment evidence files are validated by sniffing actual file content
  (magic bytes), not trusted by client-supplied filename or MIME type (confirmed by the explicit
  rejection message in `payment-submissions.service.ts`); stored with a server-generated
  `storageKey`, never served from a public static path, only through an authenticated,
  ownership-checked streaming route.
- **Audit logging** is genuinely append-only by omission of any mutate/delete endpoint (§9) —
  confirmed absent across the whole `backend/src/modules` tree.
- **Race-condition safety**: multiple admin decision paths (application decision, submission
  review, social metric review) guard their state transition inside the same DB transaction using
  a `WHERE status = <expected>` conditional `updateMany`/`update`, not merely a prior `SELECT`
  check — confirmed directly in `applications.service.ts:95-113`,
  `submissions.service.ts:180-...`, `social.service.ts:241-...`.

### Potential risks (flagged, not confirmed vulnerabilities)

- **Single admin permission tier — the scaffolding exists but is wired to nothing.**
  `backend/src/middleware/require-role.ts` defines a second function, `requirePermission(permission:
  string)` (lines 23-36), built specifically for a future "support-only admin" or similar
  sub-role: an admin with an empty `User.permissions` array is unrestricted, a non-empty array
  restricts them to exactly the listed permission strings. **A grep of every file under
  `backend/src` found zero call sites of `requirePermission` anywhere except its own
  definition** — every current admin route uses only `requireRole("ADMIN")`. So today, every
  admin account has identical, full access to every endpoint in this guide, including
  Billing/Payouts, by construction, not merely by convention — there is no route that could even
  be configured to restrict a specific admin, because nothing calls the function that would do
  it. This is a recorded open product question (`docs/OPEN_CLIENT_QUESTIONS.md` — admin permission
  tiers), not a bug, but worth flagging as a real current-state risk if admin accounts are ever
  shared more widely than intended.
- **Brand directory has no pagination/search**: `GET /api/admin/brands` returns every brand
  unpaginated — not a security hole, but a scaling/usability risk as the brand count grows (no
  evidence of an actual incident; flagged as a gap, see §14.B).
- This investigation did not re-verify every single admin endpoint's authorization behavior with a
  live request in this pass (that was done in prior sessions via Supertest, see §15) — the
  `requireRole("ADMIN")` router-level guard pattern, confirmed present on all seven router files,
  is the structural reason to trust the remaining endpoints follow the same rule, not an
  endpoint-by-endpoint live retest performed specifically for this document.

No destructive security testing was performed or attempted.

---

## 12. Cross-portal relationships

Actual, source-confirmed workflow (not an idealized diagram):

1. **Admin creates a campaign** directly, or **a Brand creates+submits a draft** for admin review
   (`Campaign.reviewStatus`) — only Admin can ever set `CampaignStatus.ACTIVE` regardless of which
   path created it.
2. **Creators apply** (`CampaignApplication`, `PENDING`) to an `ACTIVE` campaign.
3. **Admin accepts or rejects** the application — acceptance atomically creates a
   `CampaignParticipant` row in the same transaction (§5).
4. **Creators submit deliverables** (`Submission`/`SubmissionVersion`) against a `CampaignDeliverable`.
5. **Admin always reviews first** (the submission rests at `SUBMITTED`, not a separate
   `ADMIN_REVIEW` status — see §6's correction); only if `Campaign.requiresBrandApproval` is
   true does Admin forward to **Brand review** (`BRAND_REVIEW`), where only that campaign's own
   brand can act.
6. **Creator resubmission** on `CHANGES_REQUESTED` routes back through Admin, never straight to
   Brand.
7. **Admin manages social metric approvals** — Creator submits (self-reported, or the one
   YouTube-API-synced exception), Admin approves/rejects; `source` is never changed by that
   decision.
8. **Admin creates financial records** — `Payment` (outgoing, creator payouts) and
   `Invoice`/`IncomingPayment` (incoming, brand billing) are two structurally separate graphs with
   zero cross-references.
9. **Creators and Brands see their own financial information** via role-scoped endpoints — a
   creator sees their own `Payment`/`Wallet`/`CreatorReferral` rows; a brand sees their own
   `Invoice`/`PaymentSubmission` rows — enforced by the ownership checks cited in §11, not merely
   by what the frontend chooses to display.

**Not supported, despite being an intuitive extension of the above**: there is no automatic link
from a completed campaign to a `Payment` record (§5's `budgetAmount` is descriptive only — no
code path turns a campaign budget into an actual payout), and no commission/revenue calculation
anywhere connects a referral to a payment amount (§8).

---

## 13. Database and API reference

### Core models (admin-relevant)

| Model | Key fields/enums | Key relations |
|---|---|---|
| `User` | `role` (`CREATOR\|BRAND\|ADMIN`), `permissions[]` (unused today), `isActive` | 1:1 `CreatorProfile`/`BrandProfile`; 1:many audit logs, notifications, reviews |
| `CreatorProfile` | `referralCode` (unique, system-generated) | socialAccounts, applications, participations, wallets, payments, scores |
| `BrandProfile` | `referredByCreatorId` (admin-set at invite time) | campaigns, invoices |
| `Campaign` | `status` (`CampaignStatus`), `reviewStatus` (`CampaignReviewStatus`, nullable), `budgetAmount` (descriptive only) | brand, createdBy, deliverables, applications, participants, submissions, invoices |
| `CampaignApplication` | `status` (`PENDING\|ACCEPTED\|REJECTED\|WITHDRAWN`) | `@@unique([campaignId, creatorProfileId])` — one application ever, no reapply |
| `CampaignParticipant` | `status` (`ACTIVE\|REMOVED\|COMPLETED`) | optional `applicationId` (null = admin-direct-assigned); `@@unique([campaignId, creatorProfileId])` |
| `Submission`/`SubmissionVersion`/`SubmissionReview` | `SubmissionStatus` | one `Submission` per `[participantId, deliverableId]`; versions + reviews append-only under it |
| `CreatorSocialAccount`/`SocialMetricSubmission` | `SocialAccountStatus`, `SocialMetricSource` (`SELF_REPORTED` vs `API_VERIFIED`) | YouTube sync is the only writer of `API_VERIFIED`/`METRICS_API_VERIFIED` |
| `CreatorReferral` | `status` (`ACTIVE\|REVOKED`) | `referredCreatorId @unique` — DB-enforced "referred at most once" |
| `Wallet` | `verificationStatus` (always `UNVERIFIED` today) | belongs to one creator; optionally linked from `Payment` |
| `Payment` | `status` (`PENDING→PROCESSING→PAID\|FAILED`) | creator, optional wallet, createdBy/statusUpdatedBy admins |
| `Invoice`/`InvoiceLineItem` | `status` (`InvoiceStatus`) | brand, optional campaign, lineItems, submissions, incomingPayments |
| `PaymentSubmission`/`IncomingPayment` | `PaymentSubmissionStatus` | evidence file; `IncomingPayment.submissionId @unique` |
| `BankInstructions` | one row per currency (`@@unique([currency])`) | — |
| `BrandInvitation` | `status` (`InvitationStatus`, expired-on-read) | invitedBy admin, optional referredByCreator |
| `AuditLog` | `action` (`AuditAction`, 47 values — though the admin UI's own filter dropdown and its backing Zod schema only recognize 34 of them, see §9) | nullable actor (`onDelete: SetNull`) |
| `Notification` | `type` (`NotificationType`) | per-user, optional `targetType`/`targetId` deep-link hint |

### Admin API endpoint groups (all behind `requireAuth, requireRole("ADMIN")`)

- **People** — `admin.routes.ts` (mounted at `/api/admin`): `GET /creators`, `GET /creators/search`,
  `GET /creators/:id`, `POST /creators/:id/status`, `GET /brands`, `GET /brands/:id`,
  `POST /brands/:id/status`, `POST /brand-invitations`, `GET /brand-invitations`,
  `POST /brand-invitations/:id/revoke`, `GET /audit-log` (System, see below).
- **Campaigns** — `admin-campaigns.routes.ts` (mounted at `/api/admin/campaigns`):
  `GET /dashboard`, `GET /`, `POST /`, `GET /:id`, `PATCH /:id`, `POST /:id/status`,
  `POST /:id/review`, `GET /:id/deliverables`, `POST /:id/deliverables`,
  `PATCH /deliverables/:deliverableId`, `GET /applications/list`,
  `POST /applications/:applicationId/decision`, `GET /:id/participants`,
  `POST /:id/participants`, `POST /participants/:participantId/remove`,
  `GET /submissions/list`, `POST /submissions/:submissionId/review`.
- **Social** — `admin-social-metrics.routes.ts` (`/api/admin/social-metrics`): `GET /`,
  `POST /:submissionId/review`.
- **Financial** — `admin-referrals.routes.ts` (`/api/admin/referrals`): `GET /`,
  `POST /:id/revoke`. `admin-wallets.routes.ts` (`/api/admin/wallets`): `GET /` (read-only).
  `admin-payments.routes.ts` (`/api/admin/payments`): `GET /`, `POST /`, `POST /:id/status`.
  `admin-billing.routes.ts` (`/api/admin/billing`): `GET /overview`,
  `GET/POST /bank-instructions`, `GET /submissions`, `POST /submissions/:id/under-review`,
  `POST /submissions/:id/reject`, `POST /submissions/:id/verify`,
  `GET /submissions/:id/evidence`, `POST /payments/direct`, `GET /`, `POST /`, `GET /:id`,
  `PATCH /:id`, `POST /:id/issue`, `POST /:id/void`.
- **System** — audit log (`GET /api/admin/audit-log`, in `admin.routes.ts`); Account is plain
  `/api/auth/*` (not admin-specific).

### Transactional operations (`prisma.$transaction`)

Genuinely atomic, multi-step business operations (not simple parallel read batches):
- `verifySubmission` / `recordDirectPayment` (billing) — create `IncomingPayment` +
  re-aggregate + recompute `Invoice.status`, all atomically.
- `createInvoice` — invoice + line items together.
- `acceptBrandInvitation` — create `User` + `BrandProfile` + mark invitation `ACCEPTED`.
- `decideApplication` — race-safe status update (`WHERE status = PENDING`) + conditional
  `CampaignParticipant` creation.
- `adminReviewCampaign` / `adminReviewSubmission` / `reviewSocialMetricSubmission` — race-safe
  conditional status transition + review-row creation.
- `submitOrResubmit` / forward/decision paths in `submissions.service.ts` — submission status +
  version/review bookkeeping together.
- YouTube sync (`social.service.ts:198`) — account status + new metric submission row together.
- `createWallet` / `updateWallet` — atomically unsetting any other `isPrimary` wallet when a new
  one is marked primary.

### Data-isolation rules (representative, file:line)

- `payment-submissions.service.ts:32`, `invoices.service.ts:317`, `evidence.service.ts:42` —
  brand-ownership checks (`invoice.brandId !== brandId`) before any brand-facing billing read/write.
- `wallets.service.ts:17` (`getOwnWalletOrThrow`) — creator-ownership check before any wallet
  mutation.
- `admin.routes.ts:17-22` — the structural design decision that only the Admin router ever
  exposes an arbitrary-`:id` lookup.

---

## 14. Known limitations and outstanding questions

### A. Confirmed implementation limitations

- No commission/revenue/score calculation exists anywhere (Referrals, Payouts) — pure
  record-keeping, by deliberate design pending client decisions.
- Payouts never triggers a real transfer; Billing never automates bank verification — both are
  100% manual, admin-attested record-keeping.
- Only YouTube has API-verified metrics; every other platform is permanently self-reported until a
  free/approved API exists.
- A single, undifferentiated Admin permission tier — `requirePermission()` exists in
  `require-role.ts` but has zero call sites anywhere in the backend; every admin route uses only
  `requireRole("ADMIN")`, so no admin account can currently be restricted even if desired (§11).
- **The Admin Overview dashboard has an unhandled-fetch-failure bug**: `admin-overview-page.tsx`'s
  single data fetch has no `.catch()` — a failed request leaves the page spinning forever with an
  unhandled promise rejection, not a designed error state (§3). Small blast radius (one page,
  read-only stats) but a genuine, reproducible defect, not a design tradeoff.

### B. Incomplete or missing functionality

- Brand directory has no search/pagination/detail-aggregation equivalent to the Phase 5 Creator
  directory — a real, practical gap as brand count grows.
- No self-serve password reset for any role, including Admin.
- No email/push notification channel — in-app polling only.
- The former "Content & Support" nav group (Success Stories, Support) was removed as an unbuilt
  placeholder — rebuilding either requires real client content (public case-study data; real
  support-channel details) that was never supplied.
- **The Creator detail page shows no payment, earnings, or wallet information at all** — not even
  read-only (§4). An admin investigating one creator's financial history must separately navigate
  to Payouts (filtered by that creator) or the read-only Wallets listing; there is no cross-link
  from the detail page to either.
- **`ParticipantStatus.COMPLETED` is a fully-typed, fully-styled dead enum value** (§5) — no code
  path in the backend ever writes it. Either wire a real trigger for it (e.g. cascading from
  `Campaign.status → COMPLETED`) or remove it; leaving it as-is risks a future developer assuming
  it's reachable when it isn't.
- **The admin audit-log action filter is stale** — 13 of the `AuditAction` enum's 47 values
  (essentially all of Phase 8's billing actions) aren't in the frontend type or the backend's
  `?action=` Zod schema, so entries for those actions can't be filtered to individually, even
  though they're correctly recorded and visible under "All actions" (§9).
- **The social-metrics review queue's platform filter is dead code** — implemented in the service
  layer's `where` clause but unreachable because the HTTP-facing Zod schema doesn't accept a
  `platform` query param, and the Admin UI has no control for it anyway (§7).

### C. Product decisions that have not been confirmed

- Admin sub-permission tiers (finance vs. support-only).
- Wallet address verification method.
- Referral/commission percentage rules.
- Final support-channel contact details (blocks rebuilding Support if ever prioritized).

### D. Documentation that is stale or inconsistent with the actual implementation

- **The most significant finding in this category: the Prisma schema's own doc comment on
  `SubmissionStatus` describes behavior the code deliberately does not implement.**
  `schema.prisma:167-171` states "`SUBMITTED → ADMIN_REVIEW` happens automatically," but
  `submission-lifecycle.ts`'s own top comment explains this was a deliberate simplification: the
  submission never advances to `ADMIN_REVIEW` in the current implementation — `SUBMITTED` is the
  one real resting state, and `ADMIN_REVIEW` is kept only for forward-compatibility (§6). This is
  a stale comment *inside the schema itself*, not just an external markdown doc drifting from
  code — worth fixing the schema comment directly (low-risk, comment-only change) so a future
  reader doesn't trust the wrong one of the two contradicting comments.
- `CLAUDE.md` (pre-this-audit) still describes `brand profile` as a placeholder in one spot
  (`src/pages/brand/brand-profile-page.tsx` is in fact a real, functional page backed by
  `brandProfileService`/`BrandProfileForm` — confirmed by reading the file directly). This is a
  pre-existing inaccuracy unrelated to this investigation; flagged here per the instruction not to
  omit inconvenient findings, not corrected (this task is read-only).
- Some historical phase docs (e.g. `docs/PHASE10_PORTAL_NAVIGATION.md`) describe the admin nav
  including the now-removed "Content & Support" group — the removal was already annotated with a
  correction footnote in that doc in a prior task, so this is expected, intentional historical
  record, not an oversight.

### E. Potential improvements worth considering for V1 (not auto-recommended)

- A searchable/paginated Brand directory mirroring Creators' Phase 5 upgrade — moderate value,
  low risk, grows in importance with brand count.
- A real admin sub-permission model, if admin accounts are ever shared beyond a small trusted
  team — low urgency today given the single-admin-tier answer already on record, but worth
  revisiting before onboarding more admin users.
- Add the `.catch()` and a retry affordance to the Overview dashboard fetch — trivial fix, pure
  robustness, no product decision required.
- Either remove `ParticipantStatus.COMPLETED` or wire a real trigger for it — low effort either
  way, worth resolving before it's mistaken for working.
- Extend the audit-log filter schema (frontend type + Zod enum) to the full 47-value list — a
  small, mechanical fix with no business-rule implications.
- A "view this creator's payments/wallets" link from the Creator detail page — low effort,
  meaningful admin-workflow convenience.
- Nothing above should be read as "must build" — each is a genuine current gap, prioritization is
  a product call outside this document's scope.

---

## 15. Testing and verification

### Backend (executed in this investigation, read-only, against the existing test DB)

`npm run test` inside `backend/`: **405 passed (405), 24 test files, 0 failed.** (Re-run and
independently re-confirmed during the final compilation/verification pass on this guide — same
exact numbers both times.)

Coverage by Admin module (file: approx. test count):
- **People** — `invitations.test.ts` (25, brand invitation create/accept/revoke/expiry lifecycle),
  `admin-creators-directory.test.ts` (16, search/filter/detail), `account-status.test.ts` (14,
  activate/deactivate enforcement for both creators and brands).
- **Campaigns** — `campaigns-admin.test.ts` (12, CRUD + lifecycle transitions + role rejection),
  `campaigns-brand-review.test.ts` (25, brand-draft review workflow), `campaigns-creator.test.ts`
  (30, application/participation from the creator side, exercised against admin decision
  endpoints), `campaigns-dashboards.test.ts` (6), `campaigns-isolation.test.ts` (6, cross-role
  data isolation).
- **Submissions** — covered inside `campaigns-creator.test.ts` and `campaigns-brand-review.test.ts`
  rather than a dedicated file (no separate `submissions.test.ts` found).
- **Social** — `social-accounts.test.ts` (23), `youtube-sync.test.ts` (14, API-sync-only path,
  `fetch` mocked so no real network call is ever made).
- **Financial** — `referrals.test.ts` (15), `payments.test.ts` (18), `wallets.test.ts` (11,
  read-only admin listing + creator-owned mutation), `billing-invoices.test.ts` (40, the largest
  single file — invoice lifecycle), `billing-payments.test.ts` (21, submission/verify/reject),
  `billing-evidence.test.ts` (7, ownership-checked streaming).
- **System** — `audit-log.test.ts` (8, read/filter), no dedicated Admin-Account test file (covered
  indirectly via `auth-password-change.test.ts`, 14).
- **Cross-cutting** — `authorization.test.ts` (15, role-rejection across endpoints), `auth.test.ts`
  (17), `auth-google.test.ts` (19), `remember-me.test.ts` (16), `notifications.test.ts` (23).

### Frontend (executed in this investigation, read-only)

`npm run test` at repo root: **229 passed (229), 30 test files, 0 failed.** (Re-run and
independently re-confirmed during the final compilation/verification pass on this guide — same
exact numbers both times, and no source files were changed by this investigation.)

Admin-specific `.test.tsx` files found: only three —
`src/features/billing/components/admin-invoice-form.test.tsx`,
`src/features/billing/components/admin-submissions-panel.test.tsx`,
`src/features/social/components/admin-social-metrics-panel.test.tsx` — plus
`src/components/navigation/portal-sidebar.test.tsx` and
`src/constants/app-navigation.test.ts`, which cover the admin nav shell rather than any specific
page. **This confirms `CLAUDE.md`'s own "Known limitations" note is still accurate**: no RTL tests
exist for most Phase 2-6 Admin page components (e.g. `admin-overview-page`, `admin-creators-page`,
`admin-creator-detail-page`, `admin-brands-page`, `admin-campaigns-page`,
`admin-campaign-detail-page`, `admin-payouts-page`, `admin-referrals-page`,
`admin-audit-log-page`, `admin-account-page` all have zero `.test.tsx` files).

### Prior-session browser verification (not re-run in this pass)

Earlier work in this project (summarized from this session's own prior conversation, not
re-verified here) ran real Playwright browser checks confirming: the Admin nav currently renders
exactly `Overview / People / Campaigns / Financial Management / System` across desktop and mobile
viewports with no console errors; the removed "Content & Support" routes correctly 404 via
`PortalNotFoundPage`; and Creator/Brand navigation is unaffected. That verification is cited here
as prior-session context, not claimed as something performed as part of this read-only audit.

### Missing/weak coverage, stated plainly

- **No frontend component/page tests for the large majority of Admin screens** — the heaviest gap.
  Backend logic is well-covered; the UI layer consuming it is almost entirely unverified by
  automated tests.
- **No dedicated Admin-Account-page test** beyond the shared password-change backend test.
- **No dedicated Submissions-module backend test file** — coverage exists but is folded into
  campaign test files, making it less discoverable/maintainable as a standalone concern.
- **Brand directory has no tests specific to a paginated/searchable view** — consistent with §14.B,
  since that feature doesn't exist to test.

---

## 16. Final deliverable summary

### Complete Admin Portal navigation map

```
/app/admin                         Overview
/app/admin/creators                People → Creators (list)
/app/admin/creators/:id            People → Creators (detail)
/app/admin/brands                  People → Brands
/app/admin/campaigns               Campaigns → Campaigns (list)
/app/admin/campaigns/new           Campaigns → Campaigns (create)
/app/admin/campaigns/:id           Campaigns → Campaigns (detail)
/app/admin/campaigns/:id/edit      Campaigns → Campaigns (edit)
/app/admin/submissions             Campaigns → Submissions
/app/admin/social-metrics          Campaigns → Social statistics
/app/admin/referrals               Financial Management → Referrals
/app/admin/payouts                 Financial Management → Payouts
/app/admin/billing                 Financial Management → Billing (list)
/app/admin/billing/new             Financial Management → Billing (create)
/app/admin/billing/:id             Financial Management → Billing (detail)
/app/admin/audit-log               System → Audit log
/app/admin/account                 System → Account
```

### Admin capability matrix

| Capability | Create | Read | Update | Delete |
|---|---|---|---|---|
| Creator account | — (self-registers) | ✅ | status only (activate/deactivate) | — |
| Brand account | via invitation | ✅ | status only | — |
| Brand invitation | ✅ | ✅ | revoke | — (no delete, expiry is computed) |
| Campaign | ✅ | ✅ | ✅ (details, status, review decision) | — (archive, never delete) |
| Application decision | — | ✅ | ✅ (accept/reject only, once) | — |
| Participant | ✅ (direct-assign) | ✅ | remove (soft) | — |
| Submission review | — | ✅ | ✅ (decision only) | — |
| Social metric | — | ✅ | ✅ (approve/reject only) | — |
| Referral | — | ✅ | revoke only | — |
| Wallet | — | ✅ (read-only) | — | — |
| Payment (payout) | ✅ | ✅ | status only | — |
| Invoice | ✅ | ✅ | ✅ (draft), issue, void | — (void, never delete) |
| Payment submission | — | ✅ | review decision only | — |
| Bank instructions | ✅ | ✅ | ✅ | — |
| Audit log | (system-written) | ✅ | — | — |

### Cross-portal workflow summary

See §12 in full — Admin owns campaign activation and all terminal review decisions; Brands author
their own draft campaigns and review forwarded submissions for campaigns requiring their approval;
Creators apply, participate, submit, and resubmit. Financial records flow in two directions that
never intersect: Payouts (Admin → Creator, outgoing) and Billing (Brand → platform, incoming).

### Known limitations and unresolved decisions

See §14 in full for the complete A-E breakdown.

### Recommended learning order

1. **§2 + §11** — the nav/shell and the authorization model first; everything else assumes you
   understand that `RouteGuard` is cosmetic and every real check is server-side.
2. **§5 + §6** — Campaign and Submission lifecycles, the two state machines everything else hangs
   off of.
3. **§4** — People management, since Creators/Brands are the actors in every other workflow.
4. **§7** — Social Statistics, a smaller, self-contained workflow that illustrates the
   self-reported-vs-API-verified distinction used throughout the product.
5. **§8** — Financial Management last, since it's the most model-heavy area and benefits from
   already understanding Campaigns (for the "budget is descriptive only" distinction) and People
   (for referral attribution).
6. **§9 + §10** — System and Notifications, cross-cutting infrastructure best understood once the
   core domain workflows above are familiar.
7. **§13 + §14 + §15** — technical reference and limitations, to consult while implementing or
   deciding what to build next, not to memorize up front.
