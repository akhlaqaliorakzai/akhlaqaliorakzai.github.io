# Creator League — Platform Architecture & Cross-Portal Workflow Guide

**Status: read-only investigation, produced 2026-12-24.** This guide was built by reading current
source directly — `backend/prisma/schema.prisma`, every router/service file it cites, every page
component it cites, and the frontend test suite — not by restating prior documentation unchecked.
Where an earlier guide (`docs/ADMIN_PORTAL_PRODUCT_AND_TECHNICAL_KNOWLEDGE_GUIDE.md`,
`docs/ADMIN_PORTAL_FINAL_AUDIT_AND_READINESS_REPORT.md`, `docs/CREATOR_PORTAL_AUDIT.md`) is
accurate, this guide reuses its findings with a fresh citation rather than re-deriving them from
scratch; where an earlier guide turned out to be stale, this guide says so explicitly and cites
the current source that proves it. No application source, test, schema, database, or
configuration file was modified while producing this document.

---

## 1. Executive overview

Creator League is one web application serving four distinct experiences from one frontend
codebase, one Express backend, and one PostgreSQL database:

1. **Public Website** — unauthenticated marketing site (`/`, `/projects`, `/creators`,
   `/tracking`, `/start-campaign`) plus the account entry points (`/login`, `/join`,
   `/accept-invite/:token`). Almost entirely **frontend-only, static/mock data** — the one
   meaningful exception is that `/login`, `/join`, and `/accept-invite/:token` genuinely create
   real sessions and real accounts against the real backend.
2. **Creator Portal** (`/app/creator/*`) — individual creators discover and apply to campaigns,
   submit content, manage their profile/social stats, and view (never create) their own payment,
   referral, and wallet records.
3. **Brand Portal** (`/app/brand/*`) — brand accounts (onboarded by Admin invitation only, no
   self-registration) author/submit campaign drafts for Admin approval, review forwarded creator
   submissions, and manage their own incoming invoices/payment evidence.
4. **Admin Portal** (`/app/admin/*`) — the one role with create/approve/reject authority over
   almost everything: campaigns, applications, submissions, social-metric approvals, referral
   revocation, outgoing creator payments, and incoming brand billing.

**The defining architectural fact of this product**: almost nothing here moves real money or
calls a paid third-party API. Every financial record (`Payment`, `Invoice`, `IncomingPayment`,
`PaymentSubmission`) is manually created or manually verified by an Admin after a transaction
happened somewhere else entirely — confirmed by direct reading of every financial service file's
own code comments, not inferred. The one real external integration is Google (Sign-In and the
free YouTube Data API for subscriber-count sync); every other "integration" (X, Instagram,
CoinMarketCap, Binance Square statistics; any payment gateway; any blockchain) is either
self-reported data entry or explicitly not built, for documented reasons (cost, required paid
tier, or an unconfirmed product decision) — never silently faked as if it were real.

**Authorization is server-enforced, not frontend-enforced.** Every privileged backend router
applies `requireAuth` + `requireRole(...)` as its first middleware; the frontend's `RouteGuard` is
confirmed-cosmetic (it could be deleted and every backend route would still correctly reject the
wrong role). Session validity (including account deactivation) is re-checked fresh from the
database on every single request — not cached, not JWT-based.

---

## 2. Architecture diagram

```mermaid
flowchart TB
    subgraph Client["Browser — one React SPA (Vite + React Router)"]
        Public["Public Website\n/, /projects, /creators, /tracking, /start-campaign\n/login, /join, /accept-invite/:token"]
        CreatorUI["Creator Portal\n/app/creator/*"]
        BrandUI["Brand Portal\n/app/brand/*"]
        AdminUI["Admin Portal\n/app/admin/*"]
        Shared["Shared shell: AppLayout, RouteGuard,\nAuthProvider, ThemeProvider, api-client.ts"]
    end

    subgraph Backend["Express API (backend/src)"]
        AuthMW["requireAuth (session + isActive, fresh DB read)\nrequireRole (default-deny)\nCSRF double-submit"]
        AuthRoutes["/api/auth/*"]
        CreatorRoutes["/api/creators/*\n/api/creators/campaigns/*"]
        BrandRoutes["/api/brands/*\n/api/brands/campaigns/*\n/api/brands/billing/*"]
        AdminRoutes["/api/admin/*\n/api/admin/campaigns/*\n/api/admin/social-metrics/*\n/api/admin/referrals/*\n/api/admin/wallets/*\n/api/admin/payments/*\n/api/admin/billing/*"]
        NotifRoutes["/api/notifications/*"]
    end

    subgraph DB["PostgreSQL (Prisma, 28 models)"]
        Identity[("User, CreatorProfile,\nBrandProfile, Session,\nExternalAuthAccount")]
        CampaignG[("Campaign, CampaignApplication,\nCampaignParticipant,\nCampaignDeliverable,\nSubmission/Version/Review,\nCampaignReview")]
        SocialG[("CreatorSocialAccount,\nSocialMetricSubmission,\nCreatorScore (unused)")]
        FinanceOut[("CreatorReferral, Wallet,\nPayment (outgoing)")]
        FinanceIn[("Invoice, InvoiceLineItem,\nPaymentSubmission,\nIncomingPayment,\nBankInstructions,\nUploadedFile")]
        SystemG[("AuditLog, Notification,\nBrandInvitation")]
    end

    subgraph External["External integrations"]
        Google["Google Identity Services\n(Sign-In verification)"]
        YouTube["YouTube Data API v3\n(free tier, API key only)"]
    end

    Public --> Shared
    CreatorUI --> Shared
    BrandUI --> Shared
    AdminUI --> Shared
    Shared -->|fetch, credentials: include,\nCSRF header| AuthMW
    AuthMW --> AuthRoutes & CreatorRoutes & BrandRoutes & AdminRoutes & NotifRoutes

    AuthRoutes --> Identity
    AuthRoutes --> Google
    CreatorRoutes --> Identity & CampaignG & SocialG & FinanceOut
    CreatorRoutes --> YouTube
    BrandRoutes --> Identity & CampaignG & FinanceIn
    AdminRoutes --> Identity & CampaignG & SocialG & FinanceOut & FinanceIn & SystemG
    NotifRoutes --> SystemG

    CampaignG -.writes.-> SystemG
    SocialG -.writes.-> SystemG
    FinanceOut -.writes.-> SystemG
    FinanceIn -.writes.-> SystemG
```

---

## 3. Frontend routing and portal boundaries

**Router**: `src/app/router/index.tsx` — a single `createBrowserRouter` with exactly two top-level
branches:
- `RootLayout` (public navbar/footer shell) — hosts the Public Website pages plus `/login`,
  `/join`, `/accept-invite/:token`, and a catch-all 404.
- `AppLayout` (authenticated portal shell, `path: "/app"`) — hosts `AppIndexRedirect` (sends a
  logged-in visitor to their own role's root, or `/login` if unauthenticated), `/app/unauthorized`,
  `/app/notifications` (role-agnostic — every role has its own notifications), and three
  `RouteGuard`-gated branches: `creator`, `brand`, `admin`.

**`RouteGuard`** (`src/app/layouts/route-guard.tsx`) is a pathless layout route: renders
`<Outlet/>` only if `useAuth().session.role` matches the branch's declared role, else redirects to
`/app/unauthorized`. **This is a UI convenience only** — confirmed by reading every backend router
file: each one independently re-checks role server-side via `requireRole(...)`, so deleting
`RouteGuard` entirely would change nothing about what data a wrong-role session could actually
reach.

**Every page is lazy-loaded** (`React.lazy` + a shared `withSuspense()` helper using `PageLoader`
as the fallback) — confirmed by reading the full import list in `router/index.tsx` (26 lazy
imports for authenticated-portal pages alone).

**Total route surface** (counted directly from `router/index.tsx`):
- Public: 10 routes (`/`, `/projects`, `/projects/:slug`, `/creators`, `/creators/:slug`,
  `/tracking`, `/start-campaign`, `/login`, `/join`, `/accept-invite/:token`) + a catch-all.
- Creator: 8 routes under `/app/creator`.
- Brand: 8 routes under `/app/brand`.
- Admin: 16 routes under `/app/admin`.
- Plus `/app` (index redirect), `/app/unauthorized`, `/app/notifications`, and a portal-side
  catch-all (`PortalNotFoundPage`).

---

## 4. Backend architecture

**Entry point**: `backend/src/app.ts` — one Express app, middleware applied in this exact order:
`cors` (credentialed, origin locked to `env.FRONTEND_ORIGIN`) → `express.json()` → `cookieParser()`
→ `sessionMiddleware` → `csrfBootstrap` (issues/refreshes the CSRF cookie) → `requireCsrf`
(rejects any unsafe-method request whose CSRF header doesn't match its cookie) → then the 13
mounted routers, in this order:

```
/api/auth              authRouter
/api/creators          creatorsRouter
/api/creators/campaigns  creatorCampaignsRouter
/api/brands            brandsRouter
/api/brands/campaigns  brandCampaignsRouter
/api/admin             adminRouter
/api/admin/campaigns   adminCampaignsRouter
/api/admin/social-metrics  adminSocialMetricsRouter
/api/admin/referrals   adminReferralsRouter
/api/admin/wallets     adminWalletsRouter
/api/admin/payments    adminPaymentsRouter
/api/admin/billing     adminBillingRouter
/api/brands/billing    brandBillingRouter
/api/notifications     notificationsRouter
```

**Organization pattern, consistent across every module**: `*.routes.ts` (Express `Router`,
role-gated once via `router.use(requireAuth, requireRole(...))` at the top — not per-route) →
`*.schemas.ts` (Zod validation, parsed before any service call) → `*.service.ts` (the actual
Prisma/business logic, the only layer that touches the database) → an optional `*-lifecycle.ts`
(an explicit state-transition allow-list function, e.g. `campaign-lifecycle.ts`,
`payment-lifecycle.ts`, `submission-lifecycle.ts`) for anything with a status machine.

**Authorization ownership pattern, consistent across every module**: a caller's own
`CreatorProfile.id`/`BrandProfile.id` is resolved **only** from `req.user.id` (the session), via
shared helpers (`getOwnCreatorProfileIdOrThrow`/`getOwnBrandProfileIdOrThrow`,
`backend/src/utils/session-profile.ts`) — never from a request body or URL parameter. Every
privileged write re-fetches its target row and checks ownership before acting, returning `404`
(not `403`) on a mismatch — a deliberate anti-probing pattern used throughout, so a guessed ID
leaks nothing about whether it exists. **Admin's own router is the sole place in the entire API
that exposes an arbitrary `:id` lookup** — neither the Creator nor Brand router has any
`:id`-parameterized route reachable by that role, confirmed by `admin.routes.ts`'s own top-of-file
comment and independently by reading both other routers.

**Race-condition safety**: every multi-step decision (application accept/reject, submission
review, social-metric review, payment verification) runs inside `prisma.$transaction`, with the
state transition itself conditioned on a `WHERE status = <expected>` clause as part of the
update — not a prior `SELECT` followed by a separate write — so a concurrent duplicate decision
affects zero rows the second time rather than also succeeding.

**File handling**: the only file-upload/download surface in the whole backend is Phase 8's
billing-evidence system (`multer` memory storage, `MAX_EVIDENCE_FILE_BYTES` limit, one file per
request). An uploaded file's *actual bytes* are sniffed via magic numbers
(`sniffEvidenceFileType`) before being trusted as JPG/PNG/PDF — never trusted from a
client-supplied filename or MIME type. Files are written to a server-generated `storageKey` via
`saveEvidenceFile`/`readEvidenceFile` (`backend/src/utils/file-storage.ts`) and served only
through an authenticated, ownership-checked streaming route with `Content-Disposition: attachment`
— never a public static path, never `inline`. No submission (campaign deliverable) or social-metric
evidence supports file upload — both of those are URL-only fields.

---

## 5. Database / entity relationship overview

28 Prisma models, grouped by concern (counted directly from `backend/prisma/schema.prisma`):

**Identity & sessions**: `User` (`role: CREATOR|BRAND|ADMIN`, `isActive`, `permissions[]`
unused), `CreatorProfile`, `BrandProfile`, `ExternalAuthAccount` (Google link, Creator-only),
`Session` (`connect-pg-simple`-backed, not JWT).

**Campaign/submission graph**: `Campaign` (`status: CampaignStatus`, `reviewStatus:
CampaignReviewStatus?` nullable — two independent axes), `CampaignApplication`,
`CampaignParticipant`, `CampaignDeliverable`, `Submission`/`SubmissionVersion`/`SubmissionReview`,
`CampaignReview` (the Admin-decision-on-a-Brand-draft history, distinct from `SubmissionReview`).

**Social**: `CreatorSocialAccount`, `SocialMetricSubmission`, `CreatorScore` (schema-only, zero
readers/writers anywhere — confirmed by its own doc comment and a direct grep).

**Outgoing finance (Admin → Creator)**: `CreatorReferral`, `Wallet`, `Payment`.

**Incoming finance (Brand → platform)**: `Invoice`, `InvoiceLineItem`, `PaymentSubmission`,
`IncomingPayment`, `BankInstructions`, `UploadedFile`.

**System**: `AuditLog`, `Notification`, `BrandInvitation`.

**Key relationship facts, verified directly:**
- `CampaignApplication` has `@@unique([campaignId, creatorProfileId])` — one application per
  creator per campaign, ever, in this phase.
- `CampaignParticipant` has `@@unique([campaignId, creatorProfileId])` and a nullable
  `applicationId` (null = Admin-direct-assigned, no application).
- `Submission` has `@@unique([participantId, deliverableId])` — one Submission row per
  deliverable per participant for the whole campaign; resubmissions add `SubmissionVersion` rows
  under the same `Submission`, never a new `Submission`.
- `CreatorReferral.referredCreatorId` is `@unique` — a creator can be referred at most once,
  database-enforced, not just app-level.
- `IncomingPayment.submissionId` is `@unique` — the same brand payment submission can never be
  verified twice; a concurrent second attempt hits Postgres error `P2002` and is converted to a
  clean `409`.
- `BankInstructions` has `@@unique([currency])` — one configured bank account per currency.
- **The `Payment` (outgoing, Creator-facing) and `Invoice`/`PaymentSubmission`/`IncomingPayment`
  (incoming, Brand-facing) model graphs have zero cross-references** — confirmed by the schema's
  own section banner stating neither is reachable from the other, "because the two money flows go
  in opposite directions and must never be mixed."
- `Campaign.budgetAmount`/`currency` are **descriptive-only** fields — no code path anywhere
  derives a `Payment` or feeds Payouts/Billing from them (confirmed by the schema's own comment
  and independently by a grep of every write to the `Payment`/`Invoice` models finding no campaign
  budget reference).

---

## 6. Authentication and authorization model

**Sessions**: `express-session` + `connect-pg-simple` (never JWT) — chosen specifically so a
revoked/deactivated account's access dies on its *next request*, not at a cached token's
expiry. Cookie name `cl_session`, `httpOnly: true` always. A plain login produces a true
browser-session cookie (no `Max-Age`) capped server-side at a 1-day inactivity TTL
(`rolling: true` refreshes it on every active request); checking "Remember me" at `/login` or
`/google` sets a 14-day persistent cookie — both the cookie's own `Expires` and the store's
`expire` column derive from the same `PERSISTENT_SESSION_MAX_AGE_MS` value, so they can never
drift apart.

**`requireAuth`** (`backend/src/middleware/require-auth.ts`, read in full for this guide):
re-queries the user **fresh from the database on every single request**, keyed only by
`req.session.userId`. If the user is missing or `!user.isActive`, the session is cleared
server-side and a `401` returned immediately — there is no cached "was active at login" state.
This is independently confirmed by backend tests covering immediate deactivation for both Creator
and Brand accounts.

**`requireRole`** (`backend/src/middleware/require-role.ts`, read in full): default-deny — a
missing or non-matching role is rejected with `403`. A second function, `requirePermission
(permission: string)`, is fully and correctly implemented (empty `User.permissions[]` =
unrestricted; non-empty = allow-listed to exactly those strings) but **a repo-wide grep found
zero call sites anywhere outside its own definition** — every admin route today uses only
`requireRole("ADMIN")`, so every admin account currently has identical, full access by
construction. This is a recorded open product question, re-confirmed current in this pass, not a
bug.

**CSRF** (`backend/src/middleware/csrf.ts`, read in full): stateless double-submit scheme — the
token is `${nonce}.${hmac-sha256(nonce)}`, verified with `timingSafeEqual` (not a plain `===`,
avoiding a timing side-channel), applied to every non-safe HTTP method, and deliberately **not
tied to `req.session`** so it also protects pre-login register/login requests.

**Google Sign-In** (`backend/src/modules/auth/google.service.ts`): the raw ID token is
independently verified server-side before anything is trusted — never taken at face value from
the client. Account-linking rules explicitly can never create or sign into an Admin or Brand
account via Google — only Creator.

**Role matrix at a glance**:

| Role | Self-registration | Entry point | Can be created by |
|---|---|---|---|
| Creator | Yes (email/password or Google) | `/join`, `/login` | Self |
| Brand | **No** | `/accept-invite/:token` only | Admin invitation |
| Admin | No | `/login` only | A bootstrap process outside normal app flow (`ADMIN_BOOTSTRAPPED` audit action exists but no self-serve admin-creation UI exists anywhere) |

---

## 7. Portal responsibility matrix

Legend: **C** create, **R** read, **U** edit/update, **A** approve/reject, **T** trigger a status
transition, **$** financial-data access. "—" = no access at all. A cell listing a role means that
role *can* do it; the absence of a role from a cell means that role structurally cannot (enforced
server-side, not merely hidden in the UI).

| Entity | Create | Read (own) | Read (others') | Edit | Approve/Reject | Status transitions | Financial access |
|---|---|---|---|---|---|---|---|
| Creator account | Creator (self) | Creator, Admin | Admin only | Creator (profile fields), Admin (status only) | — | activate/deactivate: Admin | — |
| Brand account | Admin (invitation) | Brand, Admin | Admin only | Brand (profile fields), Admin (status only) | — | activate/deactivate: Admin | — |
| Campaign | Admin (direct) or Brand (draft) | Creator (ACTIVE+participating), Brand (own), Admin (all) | — | Admin (full), Brand (own draft, while editable) | Admin reviews a Brand draft | Admin-only (`/status`); Brand draft submit/withdraw is a separate `reviewStatus` axis | Admin sees `budgetAmount` (display-only) |
| CampaignApplication | Creator (apply) | Creator (own), Admin (all) | — | — (no edit) | **Admin only** | PENDING→{ACCEPTED,REJECTED} (Admin) or →WITHDRAWN (Creator, own, while PENDING) | — |
| CampaignParticipant | Admin (direct-assign) or system (on accept) | Creator (own), Brand (own campaign's), Admin (all) | — | — | — | Admin removes (soft, `REMOVED`) | — |
| CampaignDeliverable | Admin (campaign-scoped) | Creator (participating), Brand (own), Admin | — | Admin (also a dormant Brand-side update endpoint exists — see §13) | — | — | — |
| Submission | Creator (submit/resubmit) | Creator (own, full history), Brand (own campaign's, filtered history), Admin (all, full history) | — | — | **Admin always decides first; Brand decides only if Admin forwards** | SUBMITTED→{APPROVED,REJECTED,CHANGES_REQUESTED,BRAND_REVIEW} (Admin); BRAND_REVIEW→{APPROVED,REJECTED,CHANGES_REQUESTED} (Brand, own only) | — |
| Social statistics | Creator (submit; or YouTube API sync, Creator-initiated) | Creator (own), Admin (all) | — | — | **Admin only** (approve/reject; never edits the numbers) | PENDING→{APPROVED,REJECTED} (Admin); `API_VERIFIED` set only by the YouTube-sync code path | — |
| Invoice (incoming) | **Admin only** | Brand (own, never DRAFT), Admin (all) | — | Admin (DRAFT only) | — | Admin: issue, void | $ Brand, $ Admin |
| PaymentSubmission (evidence) | Brand (own invoice) | Brand (own), Admin (all) | — | — | **Admin only** | SUBMITTED→{UNDER_REVIEW,VERIFIED,REJECTED} (Admin) | $ Brand, $ Admin |
| IncomingPayment | System, inside Admin's verify/record-direct action | Brand (own, via invoice), Admin (all) | — | — (immutable once created) | — | — | $ Brand, $ Admin |
| Payment (outgoing/creator payout) | **Admin only** | Creator (own, read-only), Admin (all) | — | — | — | PENDING→PROCESSING→{PAID,FAILED} (Admin only) | $ Creator (own), $ Admin |
| CreatorReferral | System, on redemption (Creator-initiated) | Creator (own, made+received), Admin (all) | — | — | **Admin only** (revoke) | ACTIVE→REVOKED (Admin) | — (no commission field exists) |
| Wallet | Creator (own) | Creator (own), Admin (list-only, all) | — | Creator (label/primary only — address/network immutable) | — | — | $ visible to Admin (address only, for payout reference) |
| Notification | System (triggered by other actions) | Each role, own only | — | mark-read: owner only | — | — | — |
| AuditLog | System (every mutation) | Admin only | — | — (no update/delete route exists anywhere) | — | — | — |

**Explicitly Admin-only across the whole matrix**: accepting/rejecting applications; the
first/default decision on every submission; approving/rejecting social-metric submissions;
revoking a referral; every write to `Payment` (create and every status change); creating,
issuing, and voiding an `Invoice`; every decision on a `PaymentSubmission`; account
activation/deactivation for both Creator and Brand; brand-invitation issuance/revocation; reading
the audit log.

**Available to Creator or Brand (never both, never Admin-exclusive in that direction)**: a Creator
applies/withdraws/submits/resubmits/manages their own social links, wallets, and referral
redemption; a Brand authors/edits/submits/withdraws their own campaign draft and makes the
*second*, forwarded-only decision on a submission, and submits payment evidence against their own
invoices.

---

## 8. End-to-end workflows

### 8.1 Visitor → Public Website → registration/sign-in
A visitor lands on `/` (fully static marketing content, §11) and can reach `/join` (Creator
registration) or `/login` (any role) via the navbar/CTA buttons, both wired through
`src/hooks/use-section-nav.ts`'s centralized navigation resolver (no hardcoded `href`s anywhere in
the marketing components). Registration (`creator-register-form.tsx` → `POST /api/auth/register`)
creates a `User` + `CreatorProfile` + a required `X` `CreatorSocialAccount` row together; Google
sign-in (`POST /api/auth/google`) independently verifies the ID token server-side first. Both end
with a session-regenerate and a fresh `GET /api/auth/me` call that re-derives `role` from the
database — the frontend never trusts a role value it sent itself. **Failure mode**: client-side
Zod validation blocks an invalid submission before any network call; a server-side rejection
(duplicate email, invalid token) surfaces as a toast, form state preserved. **No manual steps.**

### 8.2 Brand invitation/registration → Brand Portal access
Starting point is **always** an Admin action — there is no public brand self-registration route
anywhere. Admin creates an invitation (`POST /api/admin/brand-invitations`,
`admin-brands-page.tsx`'s `CreateInvitationDialog`); the raw acceptance token is returned exactly
once and never persisted/logged (only its SHA-256 hash is stored). The brand rep opens
`/accept-invite/:token` (`accept-invite-page.tsx`), sets a password, and `POST
/api/auth/accept-invite/:token/accept` atomically creates the `User` + `BrandProfile` and marks the
invitation `ACCEPTED` in one transaction. **Failure modes**: an expired-but-still-`PENDING`
invitation is reported as `expired` purely on read (never a second persisted status, the same
pattern used for `OVERDUE` invoices); a revoked or already-accepted token is rejected with a clear
error, never silently creating a duplicate account. **What Admin sees after**: the invitation's
status flips to `ACCEPTED` on the Brands page's invitation list; no notification fires to Admin
for this specific event (acceptance is something Admin can only discover by revisiting the list).

### 8.3 Brand campaign draft → Admin review → activation
Brand creates/edits a draft (`brand-campaign-new-page.tsx`/`-edit-page.tsx` →
`createDraftCampaign`/`updateDraftCampaign`, `Campaign.reviewStatus: DRAFT`), then submits it
(`submitCampaignForReview` → `PENDING_REVIEW`, fires `CAMPAIGN_SUBMITTED_FOR_REVIEW` to Admin).
Admin decides via `POST /api/admin/campaigns/:id/review` (`adminReviewCampaign`, transactional) →
`APPROVED | REJECTED | CHANGES_REQUESTED`, firing `CAMPAIGN_REVIEWED` back to the Brand. **Approving
the review does not activate the campaign** — confirmed by the route's own code comment: Admin
must separately call `POST /api/admin/campaigns/:id/status` to set `CampaignStatus.ACTIVE`. A
Brand can also withdraw a still-`PENDING_REVIEW` draft back to editable (`withdrawCampaignReview`,
fires `CAMPAIGN_REVIEW_WITHDRAWN`). `APPROVED`/`REJECTED` review outcomes are terminal — no reopen
flow. **What Creator sees after**: nothing changes for any Creator until Admin separately flips
`CampaignStatus` to `ACTIVE` — a reviewed-but-not-yet-activated campaign is invisible to Creator
discovery. **Failure modes**: `canBrandEditCampaign` blocks an edit attempt outside
`DRAFT`/`CHANGES_REQUESTED` with a clear `409`; the frontend's `BrandCampaignDetailPage` collapses
*any* fetch failure (not just a genuine 404) into a generic "Campaign not found" message — see
§13, P3.

### 8.4 Creator discovery → application → Admin decision → participation
Creator browses `ACTIVE` campaigns only (`GET /api/creators/campaigns`, DRAFT/PAUSED/ARCHIVED
excluded from discovery — though a paused/completed campaign a creator already participates in
remains visible to that participant specifically). Applying (`POST .../:id/apply`) is blocked if
the deadline has passed or an application already exists for that pair —
`@@unique([campaignId, creatorProfileId])` means no reapplication, ever, in this phase.
`eligibilityCriteria`/`targetPlatforms` are **descriptive display fields only** — confirmed
nothing in the backend cross-checks them against the creator's actual profile before allowing an
application through; acceptance is entirely an Admin judgment call. Admin decides
(`decideApplication`, transactional, race-safe): `ACCEPTED` creates the `CampaignParticipant` row
in the same transaction, blocked with `409` if `participantLimit` is already met. **Confirmed gap,
re-verified in this pass**: `decideApplication` writes only an `AuditLog` entry
(`CAMPAIGN_APPLICATION_DECIDED`) — it never calls `createNotification`. A Creator finds out only
by manually reopening "My Applications." **What Brand sees after**: the campaign's own
participant count increases; the Brand has no per-application visibility of who applied or was
rejected — only the resulting roster via `BrandParticipantsPanel`.

### 8.5 Creator deliverable submission → Admin review → revision/approval → optional Brand review
Creator submits a URL-only record (`postUrl`, `platform`, optional `caption`/`notes` — no file
upload exists for this) against one of their assigned deliverables. **The real state machine is
simpler than `schema.prisma`'s own comment claims**: `SUBMITTED` is the *only* persisted
"awaiting Admin" resting state — `ADMIN_REVIEW` is a forward-compatibility enum value with zero
writers anywhere in the current code (`submission-lifecycle.ts`'s own top comment explains this
was a deliberate simplification). Admin resolves a `SUBMITTED` submission in one decision:
`APPROVED | REJECTED | CHANGES_REQUESTED`, or `FORWARD_TO_BRAND` → `BRAND_REVIEW`, reachable **only**
if `campaign.requiresBrandApproval`. A `CHANGES_REQUESTED` resubmission (new
`SubmissionVersion`, same `Submission` row) always routes back through Admin first, never
straight to `BRAND_REVIEW` — confirmed deliberate by the lifecycle module's own comment ("Admin
manages the final campaign record every cycle"). **Privacy boundary, verified directly in code**:
a Brand's own query (`BRAND_SUBMISSION_INCLUDE`) only ever returns reviews it wrote itself or the
one Admin row that *was* the forward action — every private Admin↔Creator negotiation round before
a forward is excluded at the database-query level. The code's own comment states this split was
already a real, already-fixed leak in an earlier version — the current separation is deliberate
and hardened, not an open issue. **Notifications**: `SUBMISSION_CREATED` to all Admins on
submit/resubmit; `SUBMISSION_REVIEWED` to the Creator on any Admin-direct or Brand decision, or to
the Brand specifically when Admin forwards. **Terminal states**: `APPROVED`/`REJECTED` have no
reopen flow for either role.

### 8.6 Brand payment evidence → Admin verification → invoice/payment status
Brand uploads amount/date/method/reference + a receipt file against one of their own `UNPAID`/
`PARTIALLY_PAID` invoices (file-content-sniffed, never trusted by filename). Admin reviews:
`POST .../under-review`, `/reject` (reason required, **never touches `Invoice.status`**), or
`/verify` → `verifySubmission` (fully transactional): creates a real `IncomingPayment` row, marks
the `PaymentSubmission` `VERIFIED`, then **re-aggregates the full `SUM` of every `IncomingPayment`
for that invoice and recomputes `Invoice.status`** (`UNPAID → PARTIALLY_PAID → PAID`) from that
live sum — confirmed this never blindly flips a flag to "PAID." A duplicate verify attempt on the
same submission hits `IncomingPayment.submissionId`'s unique constraint and is converted to a
clean `409` rather than double-counting. **What Brand sees after**: the invoice's status and
outstanding-balance figure update immediately on next load (computed at read time, never cached) —
confirmed by direct reading of `invoices.service.ts#attachComputedFields`. **Failure modes**: a
rejected submission's `adminNotes` is shown to the Brand verbatim; re-verifying an
already-`VERIFIED` or `REJECTED` submission is blocked server-side with a clear `409`.

### 8.7 Admin creator payment → payment lifecycle → Creator Earnings
Admin creates a `Payment` (always starts `PENDING` — the schema has no field letting a creating
admin set any other initial status) and later transitions it (`PENDING→PROCESSING→{PAID,FAILED}`,
enforced identically on frontend `NEXT_STATUS` and backend `ALLOWED_TRANSITIONS`, server-side
atomic/conditional). **Confirmed: no real transfer ever happens** — `txReference` is purely
informational, entered by Admin *after* a transaction occurred entirely outside this app; no
payment-gateway SDK or blockchain library is imported anywhere in this module. Creator's Earnings
page (`GET /api/creators/me/earnings`, `/me/payments`) is **read-only** — no Creator-facing write
route to this model exists at all; the page's own copy explicitly states nothing here is generated
automatically from campaign activity. **This is a one-way, deliberately manual link**: there is no
code path anywhere that turns an approved submission into a `Payment` row — confirmed by a grep of
every write to the `Payment` model finding no caller outside the Admin payments module.

### 8.8 Creator profile/social statistics → Admin visibility and review
Creator edits profile fields and manages per-platform social links from one page
(`creator-profile-page.tsx`). YouTube is the **one** platform with a real, free API integration
(`youtube.service.ts`, API-key-only, no OAuth) — a Creator-initiated sync call atomically sets
`CreatorSocialAccount.status → METRICS_API_VERIFIED` and writes a `SocialMetricSubmission` with
`source: API_VERIFIED`, with **no Admin review step** for that specific path. Every other platform
is always manual: a Creator submits numbers, Admin approves/rejects (`PENDING → APPROVED/REJECTED`)
— **confirmed Admin approval never changes `source`**; an admin-approved self-reported number stays
labelled `SELF_REPORTED` forever, since an admin's judgment call can't actually verify it. **What
Admin sees**: the review queue (`admin-social-metrics-page.tsx`), filterable by both status and
platform (confirmed current — this filter was previously dead code, now fully wired end-to-end,
see §13). **Failure modes**: `syncSocialMetricsFromApi` returns a clear `400` for any
non-YouTube platform rather than silently pretending to sync.

### 8.9 Referral attribution → referral reporting
Two independent referral mechanisms exist. **Creator-to-creator**: a creator redeems another's
`referralCode` (`POST /api/creators/me/referrals/redeem`); the redemption service blocks
self-referral, a mutual loop, and a double-click race (caught via `P2002`, converted cleanly).
**Brand-to-creator**: `BrandInvitation.referredByCreatorId` is set **only by Admin at invitation
creation time**, copied onto `BrandProfile.referredByCreatorId` at acceptance, and never
recalculated afterward — the Brand never sees or sets this themselves. Admin can revoke a
(creator-to-creator) referral (`POST /api/admin/referrals/:id/revoke`) — an anti-fraud/
data-integrity action, confirmed **not** a commission-eligibility state, since no commission
calculation exists anywhere in this system yet. **What Creator sees**: their own referral code,
who referred them, and who they've referred (`creator-referrals-page.tsx`) — no amount, no
percentage, anywhere, on any page, for any role.

### 8.10 Notifications generated by actions → recipient visibility → navigation to relevant records
`createNotification`/`notifyAdmins` (`backend/src/utils/notifications.ts`) are a plain DB insert
wrapped in a try/catch that only logs — a notification failure can never break the action that
triggered it, confirmed by direct read. Delivery is in-app polling only (every 45 seconds, plus an
immediate local refresh after the viewer's own action) — no email, push, websocket, or SSE exists
anywhere in this mechanism, confirmed by the model's own doc comment and a grep for any
transport library. **Click-to-navigate** (`resolveNotificationRoute`,
`src/features/notifications/resolve-notification-route.ts`, read in full for this guide): a
three-tier resolver — (1) direct route-param match when the notification's `targetId` already *is*
a valid route parameter for that role (`Campaign`, `Invoice`); (2) resolved via an
already-ownership-checked lookup (currently only a Creator's own `Submission` detail, which
returns its parent campaign id); (3) fallback to the single most relevant *list* page when no
single-record route exists for that role/type (Admin's Submissions queue, Brand's Campaigns list,
Creator's My Applications/Earnings/Analytics/Profile, depending on type). Returns `null` only when
nothing applies or the tier-2 lookup itself fails (e.g. a deleted record) — the caller still marks
the notification read and shows a toast rather than silently doing nothing, confirmed by the
resolver's own doc comment and cross-checked against the admin guide's independent citation of the
same behavior.

---

## 9. Cross-portal data ownership and state transitions

| Record | Creates | Owns approval/status | Shared across portals? | Hidden from whom? |
|---|---|---|---|---|
| Campaign | Admin or Brand (draft) | Admin (both `status` and `reviewStatus` decision) | Creator sees ACTIVE+own-participating only; Brand sees own only; Admin sees all | DRAFT campaigns never visible to Creator or Brand (other than the owning Brand's own draft) |
| CampaignApplication | Creator | Admin | Creator sees own; Brand has none (no per-application view); Admin sees all | — |
| Submission | Creator | Admin first, Brand second (forwarded only) | Creator sees full own history; Brand sees own-campaign, filtered (no private Admin rounds); Admin sees all, full | Admin's pre-forward negotiation rounds hidden from Brand by a database-level query filter, not a frontend hide |
| Invoice/PaymentSubmission/IncomingPayment | Admin (invoice), Brand (evidence) | Admin (verify/reject/issue/void) | Brand sees own, never DRAFT; Admin sees all | DRAFT invoices invisible to Brand entirely |
| Payment (outgoing) | Admin | Admin | Creator sees own (read-only); Admin sees all | — |
| CreatorReferral/Wallet | Creator | Admin (revoke referral only; no wallet mutation at all) | Creator sees own; Admin sees all (wallets list-only) | — |

**Atomicity, verified**: every cross-record write cited above (`decideApplication`,
`adminReviewSubmission`/`brandReviewSubmission`, `adminReviewCampaign`, `verifySubmission`,
`recordDirectPayment`, `acceptBrandInvitation`, `reviewSocialMetricSubmission`) runs inside
`prisma.$transaction`. No case was found in this pass where a status field and its dependent
summary figure could be written in two separate, non-atomic steps.

**Computed-at-read-time, never stored (so they cannot drift)**: `Invoice.effectiveStatus`'s
`OVERDUE` state (from `dueDate` vs. now), `amountPaidCents`/`outstandingCents` (summed fresh from
`IncomingPayment` rows every read), a still-`PENDING` `BrandInvitation`'s `expired` flag (from
`expiresAt` vs. now), and the creator profile-completeness percentage. This "expired/overdue-on-read"
pattern is used consistently across the codebase rather than invented per-feature.

**Frontend staleness after mutation**: confirmed pattern across the whole app — a successful
mutation's handler calls a local `refresh()`/`load()` that re-fetches from the same endpoint (not
an optimistic local patch of a cached list), so the UI reflects the server's own recomputed state
immediately after. The one place state is patched optimistically without a re-fetch is
`AdminCreatorDetailPage`'s activation toggle (status flipped in local state directly) — confirmed
safe since the toggle's own response already contains the authoritative new value, and a hard
refresh of that page would show the identical value from the server. **No cross-portal cache
exists at all** — each portal's pages fetch independently on mount; there is no shared client-side
cache (no React Query / SWR / Redux store) that could serve one portal a stale value another
portal just changed — confirmed by the absence of any such library in `package.json` and by every
page's own `useState`+`useEffect` fetch pattern.

**Where inconsistency risk was specifically checked and ruled out**: the question of whether
`Invoice.status` could ever disagree with the true sum of `IncomingPayment` rows (§8.6) — ruled out
by the transactional re-aggregation on every verify. The question of whether a `CampaignParticipant`
could exist without a valid `ACCEPTED` application or direct-assignment — ruled out, since the
only two creation paths are the transactional accept-decision and the direct-assign endpoint,
both of which immediately produce a consistent row.

---

## 10. Notifications and audit logging

Covered in depth in §8.10 (notifications) and already fully detailed in
`docs/ADMIN_PORTAL_FINAL_AUDIT_AND_READINESS_REPORT.md` §2/§6 for audit logging, re-confirmed
current in this pass: all 47 `AuditAction` enum values are now filterable end-to-end (the backend's
`listAuditLogQuerySchema` derives directly from the generated Prisma `AuditAction` enum via
`z.nativeEnum`, and the frontend's `AUDIT_ACTIONS` constant lists all 47 — both counted directly
against the schema). `AuditLog` is append-only by omission of any mutate/delete route anywhere in
the codebase, with a nullable `actorUserId` (`onDelete: SetNull`) so a deleted user's historical
actions remain visible. Every mutating service function cited throughout §8 calls `writeAuditLog()`
inline, immediately after its own transaction commits.

---

## 11. Public Website implementation review

| Page | URL | Status | Evidence |
|---|---|---|---|
| Homepage | `/` | **Static/illustrative** | `home-page.tsx` composes 9 section components (`HeroSection` through `FinalCtaSection`); every section reads from `src/data/*` static arrays through a service layer that only adds a simulated network delay (`services/async.ts#simulateLatency`) — confirmed by reading `creators.service.ts` in full: it filters/sorts an in-memory `CREATORS` array, never calls `fetch`. |
| Projects marketplace | `/projects`, `/projects/:slug` | **Static/illustrative** | Same pattern — `projects.service.ts` wraps `data/projects.ts`. |
| Creators directory | `/creators`, `/creators/:slug` | **Static/illustrative** | `creators.service.ts` (read in full for this guide) — confirmed zero network calls; shortlisting is the one genuinely real piece of client-side persistence here (`localStorage`, via `use-local-storage.ts`), not a backend feature. |
| Tracking (performance preview) | `/tracking` | **Static/illustrative** | `tracking.service.ts` follows the identical mock pattern (not re-opened line-by-line in this pass, but consistent with every other public-site service and with the existing project documentation's own framing, which this guide did not find contradicted anywhere). |
| Start a Campaign | `/start-campaign` | **Functional but not integrated with the real backend** | `start-campaign-page.tsx` renders `CampaignIntakeForm`, submitted via `campaign-intake.service.ts` (read in full): `submit()` **always** resolves `{ success: true, referenceId: "CL-BRD-####" }` after a simulated 700ms delay — it never calls any real API endpoint, and the submitted data is discarded, never persisted anywhere. The page's own comment correctly frames this as "a lead-capture form, not an account registration path" and explicitly redirects creators looking to join toward the real `/join` flow instead — so the page is honest about what it is, but the "we'll reply with a lineup proposal within two business days" copy promises a human follow-up that has no actual lead-storage mechanism behind it to make that follow-up possible today. |
| Pricing, FAQ | sections of `/`, not routes | **Static/illustrative** | `PricingSection`/`FaqSection`, backed by `pricing.service.ts`/`faq.service.ts` over static data — confirmed by the project's own architecture convention (`CLAUDE.md`'s explicit routing rule: these are homepage sections, never separate routes) and consistent with every other public section's data-flow pattern. |
| Registration (`/join`) | `/join` | **Fully real** | Genuinely creates a `User`+`CreatorProfile` via `POST /api/auth/register`, independently re-validated server-side — see §8.1. |
| Login (`/login`) | `/login` | **Fully real** | Genuinely authenticates against the real backend for all three roles, including "Remember me" (§6). |
| Brand acceptance (`/accept-invite/:token`) | `/accept-invite/:token` | **Fully real** | See §8.2. |

**Misleading-claim check**: the one finding from this review is Start a Campaign's implied human
follow-up with no backing lead-storage (above) — classified P3 in §13 (low business-impact: it's a
marketing lead form, not a workflow any other part of the product depends on, and no false claim
is made about *account creation*, which is the one thing that could otherwise mislead a visitor
into thinking they'd registered). No dead links were found — every CTA button traced in this pass
resolves through the centralized `use-section-nav.ts` resolver to a real route or in-page scroll
target, never a hardcoded `href="#"` or similar placeholder.

---

## 12. External integrations and limitations

| Integration | Real? | Scope | Cost/limitation |
|---|---|---|---|
| Google Identity Services (Sign-In) | **Real** | Creator registration/login only — schema-level guarantee an Admin or Brand account can never be created or signed into via Google | Free |
| YouTube Data API v3 | **Real** | Subscriber/video-count sync, Creator-initiated, 1-hour per-platform cooldown | Free tier, API key only, no OAuth, no billing account |
| X (Twitter), Instagram, CoinMarketCap, Binance Square statistics | **Not implemented** | Always self-reported manual entry, Admin-reviewed | Each has a documented reason (X/Instagram require a paid tier or app review; CoinMarketCap/Binance Square have no confirmed free/stable API) — not silently faked |
| Any payment gateway / bank API | **Not implemented** | All financial records are manual, admin-attested bookkeeping | Deliberate, documented product-scope decision — "no real money movement inside the app" |
| Any blockchain/web3 library | **Not implemented** | Wallet addresses are stored for reference only, never used to send/verify a transaction | Same as above |
| Email/push/SMS notification delivery | **Not implemented** | In-app polling only | Documented open product question, not a bug |

---

## 13. Cross-portal defects and integration gaps

### P1 — Major workflow gap (re-confirmed in this pass)

**P1-1. No notification fires when a Creator's campaign application is accepted or rejected.**
`decideApplication` writes only an audit-log entry. A Creator's only way to learn the outcome is
manually reopening "My Applications." This is the single biggest "did I get in?" moment in the
whole platform and is currently silent — already identified in `docs/CREATOR_PORTAL_AUDIT.md`
§11 (P1-1) and independently re-confirmed in this pass by the same grep method. **Cross-portal
angle, newly stated here**: this also means Admin never sees evidence on the Creator side that
the decision landed — there is no feedback loop at all for this specific transition, on either
side.

### P2 — Meaningful integration/reliability issues

**P2-1. `BrandCampaignDetailPage` conflates any fetch failure with "campaign not found."**
`brandCampaignsService.get(id).then(...).catch(() => setCampaign(null))` treats every error —
network failure, expired session, a genuine 404 — identically, showing "Campaign not found" with
no retry. This is the same bug class already found and fixed on the Admin side this session
(`AdminCreatorDetailPage`, `AdminBillingDetailPage` — both now distinguish a true 404 from a
retry-able failure), but the Brand Portal's equivalent page was never touched. Low severity (one
page, read path only) but worth noting as the Brand-side instance of a pattern already proven
fixable elsewhere in this exact codebase.

**P2-2. `ParticipantStatus.COMPLETED` remains a fully-typed, fully-styled dead value** across both
the Creator and Admin sides of the same data — a participant never transitions away from `ACTIVE`
even after their campaign reaches `COMPLETED`. Already identified independently in both the
Creator Portal audit and the Admin Portal final audit; restated here specifically as a
*cross-portal* consistency gap because it affects how both Creator's own "My Campaigns" view and
Admin's Participants panel represent the exact same row.

**P2-3. Several Admin-side list/detail pages still have no error-recovery UI on their initial
fetch** (`admin-campaigns-page.tsx`, `admin-campaign-detail-page.tsx`,
`admin-campaign-edit-page.tsx`, `AdminSocialMetricsPanel`) — already fully catalogued with file
citations in `docs/ADMIN_PORTAL_FINAL_AUDIT_AND_READINESS_REPORT.md` §4 (P2-1, P2-2); restated
here only to flag that the *Creator* Portal has the identical gap on its Overview/Earnings/
Referrals/Wallet/Analytics pages (per `docs/CREATOR_PORTAL_AUDIT.md` §11 P2-4) and the *Brand*
Portal shares it too (P2-1 above) — this is a platform-wide pattern, not three unrelated findings,
and the fix recipe already proven on the pages that *have* been fixed is directly reusable across
all three portals.

### P3 — Minor

**P3-1.** Start a Campaign's lead form promises a human follow-up with no real lead-storage
backing it (§11) — low impact, honest about not being account creation.

**P3-2.** A dormant Brand-side `PATCH` deliverable-update endpoint exists in
`brand-campaigns.routes.ts` (imported `updateDeliverable`) with no confirmed frontend caller found
in this pass — consistent with the Admin side's own dormant deliverable-update route already
documented in the Admin final audit; not independently re-verified for a Brand-side UI control in
this pass (label: **unverified**, not confirmed absent).

**P3-3.** The deliverables-list route for Creators (`creator-campaigns.routes.ts`) returns `403`
instead of the `404` pattern used everywhere else in the codebase — a cosmetic status-code
inconsistency, not a vulnerability (campaign existence is already publicly knowable at that
point).

### Deferred / product decision (not defects)

No commission/revenue/score calculation anywhere (Referrals, Payouts); no real money movement
anywhere; a single undifferentiated Admin permission tier; no self-serve password reset or MFA; no
email/push notification channel; eligibility criteria never programmatically enforced at
application time. All six are already documented open product questions
(`docs/OPEN_CLIENT_QUESTIONS.md`), re-confirmed still current/unresolved in this pass.

**No P0 (security, data-corruption, or financial-integrity) issue was found anywhere in this
platform-wide pass.** Every authorization boundary checked (own-record scoping via session-only
identity resolution, Admin-only arbitrary-`:id` access, role-gating applied once per router) held
up under direct re-reading of the actual middleware and route files, not merely restated from a
prior guide.

---

## 14. Known limitations and unresolved product decisions

Consolidated from §8-§13 and the three prior portal-specific audits this guide draws on, each
re-confirmed current in this pass unless otherwise noted:

- No commission/revenue/score calculation anywhere in Referrals or Payouts.
- No real money movement — Payouts never transfers, Billing never automates bank verification.
- Only YouTube has API-verified social metrics; every other platform stays self-reported
  indefinitely.
- A single, undifferentiated Admin permission tier (`requirePermission()` fully built, zero call
  sites).
- No self-serve password reset, no MFA, for any role.
- No email/push/SMS notification channel — in-app polling only.
- Eligibility criteria are descriptive, never programmatically enforced at application time
  (flagged as explicitly requiring client confirmation in the Creator Portal audit — restated,
  not re-decided, here).
- `ParticipantStatus.COMPLETED` dead enum value (§13, P2-2) — a product call on whether to wire a
  trigger or remove it.
- Public-site Start a Campaign form has no real lead-storage (§13, P3-1).
- Admin bootstrap (how the very first Admin account is created) has an audit-log action for it
  (`ADMIN_BOOTSTRAPPED`) but no self-serve UI was found in this pass — **unverified**, not
  independently traced to its actual mechanism (likely a seed script or direct DB action outside
  the app, consistent with there being no public admin-registration route anywhere).

---

## 15. Overall platform readiness observations

**Architecturally, the four experiences are genuinely one coherent product**, not four loosely
related apps sharing a login page: one session/CSRF layer, one consistent ownership-resolution
pattern, one consistent transactional-safety pattern for every state transition, and one
consistent "compute at read time, never let a derived field drift" convention applied uniformly
across invoices, participant/application status, and audit-log filtering. The places where this
guide found genuine gaps are concentrated in exactly two categories — **silent workflow
transitions with no notification** (P1-1) and **inconsistent error-recovery UI on list/detail
pages** (P2-1/P2-3) — both of which already have a proven, low-risk fix pattern demonstrated
elsewhere in this same codebase (the notification mechanism already works correctly for every
*other* trigger point; the retry-pattern fix has already been applied successfully to nine Admin
components this session without regression).

**No P0 issue, and no new P1 issue beyond the one already known and documented (P1-1), was found
in this platform-wide pass.** The platform's financial honesty — every money-related record is
explicitly, consistently, and verifiably manual/record-keeping-only, with that constraint enforced
in the code itself (no SDK, no library, no code path that could move real funds) rather than
merely asserted in documentation — is the single most load-bearing architectural fact for anyone
evaluating this product's risk surface, and it held up under direct source inspection in every
module this guide traced.

**Recommendation**: this cross-portal investigation surfaces no new blocker. The highest-value
next engineering step, if prioritized, is closing P1-1 (add the one missing notification call,
reusing existing infrastructure) and then applying the already-proven error-recovery pattern to
the remaining untouched list/detail pages across all three authenticated portals — both are
small, well-understood, low-risk changes, not open-ended investigation.

---

## Appendix: verification notes for this guide

**Read directly, in full, for this guide** (not restated from a prior document unchecked):
`backend/src/app.ts`, `src/app/router/index.tsx`, `backend/prisma/schema.prisma` (model list),
`backend/src/middleware/require-auth.ts`, `require-role.ts`, `csrf.ts`,
`backend/src/modules/brands/brands.routes.ts`, `backend/src/modules/campaigns/
brand-campaigns.routes.ts` (header), `backend/src/modules/billing/brand-billing.routes.ts`,
`src/pages/brand/brand-overview-page.tsx`, `brand-campaign-detail-page.tsx`,
`src/pages/start-campaign-page.tsx`, `src/services/campaign-intake.service.ts`,
`src/services/creators.service.ts`, `src/pages/home-page.tsx`,
`src/features/notifications/resolve-notification-route.ts`.

**Reused with fresh citation from prior, independently-verified investigations this session**:
the full Admin Portal findings in `docs/ADMIN_PORTAL_PRODUCT_AND_TECHNICAL_KNOWLEDGE_GUIDE.md` and
`docs/ADMIN_PORTAL_FINAL_AUDIT_AND_READINESS_REPORT.md` (the latter itself already corrected
several stale claims in the former against current source), and the full Creator Portal findings
in `docs/CREATOR_PORTAL_AUDIT.md`.

**Not independently re-verified in this specific pass** (and explicitly flagged as such rather
than silently assumed): `tracking.service.ts`'s exact internals (assumed consistent with every
other public-site service based on the uniform pattern observed in the three services that *were*
read in full); the Brand-side campaign-review/deliverables/participants/submissions panel
components' current line-by-line behavior (relied on the Creator/Admin audits' already-verified
backend contract these panels consume, plus this guide's own direct read of the routing layer);
the exact mechanism by which the first Admin account is bootstrapped; whether a Brand-side UI
control exists for the dormant deliverable-update endpoint (§13, P3-2).

**No application source, test, schema, database, or configuration file was modified while
producing this guide.** No commands were run against the database. Nothing was committed, pushed,
or deployed.
