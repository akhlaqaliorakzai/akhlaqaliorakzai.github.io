# Creator Portal — Complete Investigation & Audit

**Status of this document:** a point-in-time, evidence-based investigation, not a design proposal.
Every claim below is either (a) **verified** directly against current source code, schema, or a
passing test, with a file path cited, or (b) explicitly marked as a **recommendation**,
**assumption**, or **requires confirmation** where the code doesn't settle the question. Nothing
in this document was implemented — this is a read-only audit. Where a source file wasn't
re-opened line-by-line during this investigation, that's stated explicitly rather than implied.

Produced by reading: `backend/prisma/schema.prisma`, every Creator-facing backend route/service
file, every `src/pages/creator/*` page and its `src/features/*/components/creator/` components,
every backend test file touching Creator functionality, every frontend test file, and the existing
`docs/*.md` write-ups for cross-reference.

---

## 1. Creator Portal overview (plain language)

**What it is.** The Creator Portal is the part of Creator League where an individual content
creator — not a brand, not an admin — manages their own account: finding sponsored campaigns to
join, submitting the content a campaign asks for, tracking what's been paid to them, managing a
referral code, keeping a crypto wallet address on file, and keeping their profile and social-media
links up to date.

**Who uses it.** One person per account, in the `CREATOR` role. There is no team/multi-seat
concept — a Creator account belongs to exactly one person's email.

**What a Creator can do, end to end:**
- Register with email/password (or sign in with Google) and fill in a profile.
- Browse active campaigns, read what each one asks for, and apply.
- See the status of every application they've made (pending, accepted, rejected, withdrawn) and
  withdraw a still-pending one.
- Once accepted into a campaign, see exactly what content is expected (which platform, what kind
  of post) and submit a link to it.
- See every comment an Admin — or, once an Admin forwards it, a Brand — has made about their
  submission, resubmit after being asked for changes, and see the final approve/reject decision.
- Submit links to their other social media profiles and (for everything except YouTube) manually
  report follower/post counts for an Admin to review.
- Sync real, verified subscriber/video numbers from YouTube with one click (the only platform this
  app can actually verify automatically).
- See a read-only history of money records an Admin has entered for them, their own referral code
  and who's used it, and manage one or more wallet addresses — never a private key, never a seed
  phrase.
- Change their password, see notifications, log out.

**What a Creator can see but never modify:** which campaigns exist and their rules (Admin-authored,
read-only to the Creator); an Admin's or Brand's review comments on their own submissions
(read-only, but see them all); their own payment records (an Admin creates and updates these —
the Creator only ever reads); their own profile-completeness score (computed, not something you
set directly); whether a social metric submission was approved or rejected (an Admin's call).

**What always requires an Admin:** accepting or rejecting a campaign application; approving or
rejecting a content submission (a Brand can also act once an Admin forwards it to them, but only
an Admin decides whether to forward it in the first place); approving or rejecting a manually
self-reported social metric; creating or updating a payment record; deactivating an account.

**What's fully functional vs. placeholder, at a glance:**

| Feature | Status |
|---|---|
| Registration, login (password + Google), sessions, Remember Me, password change | **Fully functional** |
| Campaign discovery, application, withdrawal | **Fully functional** |
| Content submission, resubmission, Admin/Brand review | **Fully functional** |
| Profile editing, social links, manual metrics, YouTube sync | **Fully functional** |
| Analytics (approved-metrics history/trend) | **Fully functional**, but only ever shows admin-approved or YouTube-verified data |
| Earnings (read-only payment history) | **Fully functional**, but purely read-only — no money actually moves through this app |
| Referrals | **Fully functional record-keeping** — no commission/reward amount is ever calculated |
| Wallets | **Fully functional record-keeping** — never connected to an actual transfer |
| Notifications | **Fully functional**, polling-based, in-app only (no email/push) |
| **Impact Card** | **Placeholder** — literally renders a "coming in a later phase" message, no logic at all |

---

## 2. Complete navigation and page inventory

### Navigation structure (`src/constants/app-navigation.ts`, `CREATOR_NAV_GROUPS`)

```
Overview (ungrouped, always first)
Campaigns
  └─ Campaigns
Earnings
  ├─ Earnings
  ├─ Referrals
  └─ Wallet
Profile
  ├─ Profile
  ├─ Analytics
  └─ Impact Card
```

8 nav items total. Routes are centralized in `src/constants/app-routes.ts` (`APP_ROUTES.creator`),
wired in `src/app/router/index.tsx` as lazy-loaded routes under a `path: "creator"` branch guarded
by `<RouteGuard role="creator" />`.

### Page-by-page inventory

| # | Page | URL | File | Real or placeholder? |
|---|---|---|---|---|
| 1 | Overview | `/app/creator` | `creator-overview-page.tsx` | Real |
| 2 | Campaigns | `/app/creator/campaigns` | `creator-campaigns-page.tsx` | Real |
| 3 | Campaign detail | `/app/creator/campaigns/:id` | `creator-campaign-detail-page.tsx` | Real |
| 4 | Earnings | `/app/creator/earnings` | `creator-earnings-page.tsx` | Real |
| 5 | Referrals | `/app/creator/referrals` | `creator-referrals-page.tsx` | Real |
| 6 | Wallet | `/app/creator/wallet` | `creator-wallet-page.tsx` | Real |
| 7 | Profile | `/app/creator/profile` | `creator-profile-page.tsx` | Real (also hosts password change) |
| 8 | Analytics | `/app/creator/analytics` | `creator-analytics-page.tsx` | Real |
| 9 | Impact Card | `/app/creator/impact-card` | `creator-impact-card-page.tsx` | **Placeholder** (`<PortalPlaceholder>`, no logic) |

A page counts as a placeholder only if it renders the shared `PortalPlaceholder` component
(`src/components/shared/portal-placeholder.tsx`) — this was checked across every Creator page;
Impact Card is the only one that does.

### Per-page detail

**Overview** (`/app/creator`) — Dashboard-style landing page. Calls
`GET /api/creators/campaigns/dashboard`. Live counts only (no estimates). `PageLoader` while
loading.

**Campaigns** (`/app/creator/campaigns`) — Three tabs: *Discover*, *My Applications*, *My
Campaigns*. Calls `GET /api/creators/campaigns` (discovery, active-only), `GET
/api/creators/campaigns/applications/mine`, `GET /api/creators/campaigns/participations/mine`,
`POST /api/creators/campaigns/applications/:id/withdraw`. `EmptyState` for zero results per tab,
`Skeleton` rows while loading.

**Campaign detail** (`/app/creator/campaigns/:id`) — Full campaign brief (description, objective,
deliverable summary, eligibility criteria, target platforms, budget/participant-limit as
Admin-entered display fields, not editable), an Apply button (when eligible and not yet applied),
assigned deliverables + the submission form (once accepted), and the full review history for each
submission. Calls `GET /api/creators/campaigns/:id`, `POST :id/apply`, `GET :id/deliverables`, `GET
submissions/mine`, `POST :id/submissions`. Explicit "Campaign not found" state for a 404/invalid id.

**Earnings** (`/app/creator/earnings`) — Read-only payment history. Page copy explicitly states
*"Nothing here is generated automatically from campaign activity."* Calls `GET
/api/creators/me/earnings`, `GET /api/creators/me/payments`.

**Referrals** (`/app/creator/referrals`) — Own referral code, a redeem-a-code form, who referred
this creator, who this creator has referred. Page copy explicitly states *"Commission amounts
aren't calculated yet."* Calls `GET /api/creators/me/referrals`, `POST .../redeem`.

**Wallet** (`/app/creator/wallet`) — Add/edit(label+primary only)/remove wallets. Page copy
explicitly states the app *"never asks for a private key or seed phrase, and never moves funds
automatically."* Calls `GET/POST /api/creators/me/wallets`, `PATCH/DELETE .../me/wallets/:id`.

**Profile** (`/app/creator/profile`) — Edit display name/country/bio, manage each social platform's
profile URL (one card per platform), submit manual metrics, sync YouTube, **and change password**
(this is the one page that hosts `ChangePasswordForm` — there is no separate "Account Settings"
page for Creators). Also renders `OnboardingBanner`, `ProfileCompletenessMeter`,
`ProfileVisibilityCard`. Calls `GET/PATCH /api/creators/me` plus the social-account routes below.

**Analytics** (`/app/creator/analytics`) — Per-platform metrics history/trend chart. Page copy
explicitly states *"nothing is fetched automatically from any platform"* (except where YouTube
sync was actually used). A trend chart only renders with ≥2 approved historical data points;
otherwise an explicit "not enough reviewed history yet" message. Calls `GET
/api/creators/me/metrics` and the per-submission history endpoint.

**Impact Card** (`/app/creator/impact-card`) — **Confirmed placeholder.** The entire file is a
4-line `<PortalPlaceholder icon={BadgeCheck} title="Impact Card" ... milestone="Phase 5" />` call —
no data fetching, no logic.

### Loading/error/empty-state pattern (consistent across all 9 pages)

`PageLoader` (full-page spinner) while primary data is `null`/`undefined`; shared `EmptyState`
component for zero-result lists; inline `Skeleton` blocks for a couple of list views. **One real
gap found**: beyond the campaign-detail page's explicit "Campaign not found" branch, none of these
9 pages has a visible error state for a failed list-fetch (dashboard, payments, referrals, wallets,
metrics) — a network failure on first load would most likely leave the page stuck on its loading
skeleton rather than showing a clear "something went wrong, try again" message. This was not
independently browser-tested (see §12); it's a code-level observation.

---

## 3. Creator registration and authentication

### Registration

Form (`src/features/auth/components/creator-register-form.tsx`): Name, Country/Region, Email,
Password, X profile URL. **No UI exists for the optional non-X social accounts** the backend schema
actually supports (`optionalSocialAccounts`, up to 4, one each of
`COINMARKETCAP|BINANCE_SQUARE|INSTAGRAM|YOUTUBE`) — the registration form never sends this field,
so it's backend-schema-only, unreachable from the current UI. This is a real, confirmed gap between
schema capability and UI, not a guess.

**Validation** (frontend `register-schema.ts`, mirrored server-side in
`backend/src/modules/auth/auth.schemas.ts`): password 10-128 chars with at least one letter and one
number; name ≥2 chars; country/region ≥2 chars; X profile URL must be a syntactically valid URL
(not specifically validated as an `x.com`/`twitter.com` domain).

### What happens in each of the 5 requested scenarios

1. **New Creator registers** (email/password): client-side Zod validation → `POST
   /api/auth/register` → backend independently re-validates → a `User` + `CreatorProfile` + a
   required `X` `CreatorSocialAccount` row are created together → session regenerated and set →
   frontend re-fetches `/api/auth/me` → `onboardingComplete: true` immediately (country/region and
   an X link are both already on file) → lands directly on `/app/creator`.

2. **Google sign-in, first time**: the raw ID token is verified server-side
   (`google.service.ts#verifyGoogleIdToken`) before anything is trusted. A new `User` is created
   with `passwordHash: null` and a `CreatorProfile` with `countryRegion: null` and **no** X social
   account yet. `onboardingComplete: false`. `RouteGuard` (`src/app/layouts/route-guard.tsx`)
   redirects every other `/app/creator/*` route to `/app/creator/profile` until both are filled in
   — the profile page itself is explicitly exempt from this redirect so there's always a way out.

3. **Returning login** (password or Google): same regenerate-session flow;
   `onboardingComplete`/`hasPassword` simply reflect whatever's actually on file now.

4. **Incomplete onboarding**: confirmed directly by `route-guard.test.tsx`'s own passing tests —
   "redirects an incomplete creator session to the profile page instead of the overview" and
   "still lets an incomplete creator session reach the profile page itself."

5. **Admin deactivates a Creator**: `User.isActive` flips to `false`. `require-auth.ts`
   (`backend/src/middleware/require-auth.ts`) re-queries `isActive` **fresh from the database on
   every single request** (never cached) — so the very next request the deactivated creator makes,
   on any route, with any session (persistent or not), gets a `401` and has `req.session.userId`
   cleared server-side. Confirmed by `account-status.test.ts` ("deactivates a creator, who is then
   immediately logged out and blocked from logging back in") and `remember-me.test.ts` ("a
   deactivated creator's persistent (remember-me) session stops working on its very next request").

### Sessions, Remember Me, and cookies

Session middleware: `backend/src/middleware/session.ts`. Cookie name `cl_session`, always
`httpOnly: true`; `secure: isProduction`; `sameSite: "none"` in production / `"lax"` in dev.

- **No `maxAge` is set by default** — a plain login/registration produces a true browser-session
  cookie (no `Expires`/`Max-Age` at all; the browser drops it on close). Server-side, such a
  session is still capped — `connect-pg-simple`'s own `ttl` (1 day, `NORMAL_SESSION_TTL_SECONDS`)
  limits how long an *inactive* session can sit in the store, refreshed on every request via
  `rolling: true` (an actively-used session effectively never expires from inactivity; an abandoned
  one dies within a day).
- **"Remember me" checked** (`/login` and `/google` only — not `/register` or
  `/brand-invitations/:token/accept`, since neither of those has a checkbox): sets
  `cookie.maxAge = PERSISTENT_SESSION_MAX_AGE_MS` (exactly `14 days`), which both the cookie's own
  `Expires` attribute and the store's `expire` column derive from — they can't drift apart because
  they come from the same value.

### Password change

Shared by all three roles, rendered for Creators on the Profile page
(`<ChangePasswordForm />`, `backend/src/modules/auth/auth.service.ts`'s `changePassword`): if a
password already exists, `currentPassword` is required and verified; a Google-only Creator with no
password yet is "setting," not "changing," one — `currentPassword` is ignored even if sent. On
success, **every other session belonging to that user is deleted** in the same transaction (scoped
by `session.sess->>'userId'`, excluding the session making the change) — this is the mechanism by
which a Creator can kick out a device they suspect is compromised.

**Not independently re-verified in this pass**: the full line-by-line body of
`auth.service.ts#registerCreator`/`authenticate` and `google.service.ts#findOrCreateOrLinkGoogleUser`
— their behavior is corroborated by the route code and a large, specific set of passing tests
(listed in §12), but those two files' exact implementations weren't re-opened during this
investigation.

---

## 4. Campaign discovery and participation

### The four distinct concepts

- **Campaign** — an Admin-authored brief (title, description, objective, eligibility criteria,
  target platforms, deliverable summary, budget/participant-limit as display fields, application
  deadline). Exists independently of any Creator.
- **CampaignApplication** — one Creator's request to join one Campaign. `@@unique([campaignId,
  creatorProfileId])` — a Creator can apply to a given campaign at most once, ever, in this phase
  (no reapplication after withdrawal or rejection).
- **CampaignParticipant** — created only when an application is `ACCEPTED` (or, rarely, when an
  Admin assigns a creator directly with no application at all — `applicationId` is nullable for
  that case). This is "you are actually in the campaign now."
- **CampaignDeliverable** / **Submission** / **SubmissionVersion** — a Deliverable is what the
  campaign asks for (e.g. "one YouTube video"); a Submission is the one evolving record of a
  participant's response to one deliverable (`@@unique([participantId, deliverableId])` — **one
  Submission row for the whole campaign**, not one per attempt); each resubmission adds a new
  `SubmissionVersion` row rather than a new `Submission` row.

### Status lifecycles (exact enum values)

```
CampaignStatus:            DRAFT → ACTIVE → {PAUSED, COMPLETED, ARCHIVED}
                                    PAUSED → {ACTIVE, COMPLETED, ARCHIVED}
                                    COMPLETED → ARCHIVED (terminal)
                                    ARCHIVED (terminal)

CampaignApplicationStatus: PENDING → {ACCEPTED, REJECTED, WITHDRAWN}   (all three terminal)

ParticipantStatus:         ACTIVE | REMOVED | COMPLETED
                            — COMPLETED is a dead value: nothing in the codebase ever sets it.
                              A participant stays ACTIVE forever (or REMOVED if explicitly
                              removed), even after the campaign itself reaches COMPLETED.

SubmissionStatus:          SUBMITTED → {ADMIN_REVIEW (unused), BRAND_REVIEW,
                                         CHANGES_REQUESTED, APPROVED, REJECTED}
                            BRAND_REVIEW → {APPROVED, REJECTED, CHANGES_REQUESTED}
                            CHANGES_REQUESTED → (resubmit) → SUBMITTED
```

Campaign status transitions are enforced by an explicit allow-list
(`backend/src/modules/campaigns/campaign-lifecycle.ts`) and **have no side effects on existing
applications or participants** — pausing or completing a campaign never touches those rows.

### Lifecycle diagram (Creator's path)

```
 Creator browses ACTIVE campaigns
          │
          ▼
   applies (if deadline not passed, not already applied)
          │
   CampaignApplication: PENDING
          │
   ┌──────┼───────────────┐
   ▼      ▼               ▼
ACCEPTED REJECTED     WITHDRAWN (creator's own choice, only while PENDING)
   │      (end)           (end)
   ▼
CampaignParticipant created (ACTIVE)
   │
   ▼
Creator sees assigned Deliverables
   │
   ▼
submits content (URL + platform + optional caption/notes)
   │
Submission: SUBMITTED ──┐
   │                    │
   ▼                    │
Admin reviews:           │
 APPROVE ──────────► APPROVED (end)
 REJECT ───────────► REJECTED (end)
 REQUEST_CHANGES ──► CHANGES_REQUESTED ──(creator resubmits, new SubmissionVersion)──► back to SUBMITTED
 FORWARD_TO_BRAND ─► BRAND_REVIEW (only if campaign.requiresBrandApproval)
                          │
                    Brand reviews:
                     APPROVE ─────────► APPROVED (end)
                     REJECT ──────────► REJECTED (end)
                     REQUEST_CHANGES ─► CHANGES_REQUESTED ──► creator resubmits
```

### Eligibility — confirmed, not enforced programmatically

`eligibilityCriteria`/`targetPlatforms` are descriptive arrays shown to the Creator on the campaign
detail page — **nothing in the backend cross-checks them against the creator's actual profile**
before allowing an application. The only enforced rules at application time are: campaign must be
`ACTIVE`, the deadline (if any) must not have passed, and no existing application for that
(campaign, creator) pair. Whether this should ever become an automated check is a product decision,
not something the code currently does — see §11 (requires client confirmation).

### Admin review of applications

`decideApplication` (admin-only): `ACCEPTED` creates the `CampaignParticipant` row in the same
transaction, blocked with `409` if `campaign.participantLimit` is already met. **No notification is
sent to the creator for either acceptance or rejection** — confirmed by tracing every call site of
`createNotification`/`notifyAdmins` in the campaigns module; `decideApplication` only writes an
audit-log entry (`CAMPAIGN_APPLICATION_DECIDED`), never a notification. This is a confirmed,
evidence-backed gap, not a guess — see §11, classified P1.

---

## 5. Deliverables and content submissions

**Submission format**: URL-only. `createSubmissionSchema`
(`backend/src/modules/campaigns/campaigns.schemas.ts`) is `postUrl` (must validate as a URL),
`platform` (enum), optional `caption`/`notes`. **No file upload exists for submissions** — confirmed
by the absence of any `multer` import in the campaigns module and by the actual submission form
component (`creator-deliverable-card.tsx`) having no file input.

**Admin ↔ Brand review privacy — the specific mechanism, verified in code:**

`submissions.service.ts` defines two separate Prisma `include` shapes:
- `SUBMISSION_INCLUDE` — the full, unfiltered `reviews` relation (every `reviewerRole`, every
  round). Used for **both** Admin's own view and the **Creator's own view** of their submission
  (`getSubmissionForCreatorOrThrow`) — intentional, since the creator is the subject of every one
  of those reviews and should see the complete history.
- `BRAND_SUBMISSION_INCLUDE` — filters `reviews` at the database query level to only
  `reviewerRole: "BRAND"` rows, plus the one Admin row where `decision: "FORWARDED_TO_BRAND"`.
  Every private Admin-only round (a `REQUEST_CHANGES`/`APPROVE`/`REJECT` the Admin made directly,
  never forwarded) is excluded from what a Brand's own query can ever return.

The code's own comment states this split **was already a real, already-fixed bug** in an earlier
version: *"Reusing the plain SUBMISSION_INCLUDE.reviews relation here, as this code used to do,
returned the brand the entire history."* This is historical evidence that the separation is
deliberate and was specifically hardened after a real leak — the current code is correct, not an
open issue.

The frontend (`creator-deliverable-card.tsx`) labels each piece of feedback `"Admin"` or `"Brand"`
based on `review.reviewerRole`, so a Creator can tell exactly who said what.

**Notifications fired**: `SUBMISSION_CREATED` (to all Admins, on first submit or resubmit) and
`SUBMISSION_REVIEWED` (fired in three distinct contexts: Admin forwards to Brand → notifies the
Brand; Admin decides directly → notifies the Creator; Brand decides → notifies the Creator).

---

## 6. Creator profile and social statistics

### Profile

`CreatorProfile`: `displayName` (required), `countryRegion` (nullable — null only for a
Google-first signup that hasn't completed onboarding), `bio` (defaults to empty string),
`referralCode` (system-generated, never user-chosen).

**Profile completeness** (`computeProfileCompleteness`, `backend/src/modules/creators/creators.routes.ts`):
5 equally-weighted (20% each) boolean checks — display name non-empty, country/region present, bio
non-empty, has an X account, has at least one *non-X* social account. Explicitly documented in the
code as **not an eligibility gate** — nothing reads this value to restrict any action.

### Social platforms — what's genuinely automated vs. manual

| Platform | Mechanism | Status values reachable |
|---|---|---|
| YouTube | **Real API call** (`youtube.service.ts`, Google's YouTube Data API v3, free tier, no OAuth) | `METRICS_API_VERIFIED` account status, `API_VERIFIED` + `APPROVED` metric automatically — no Admin review needed |
| X, CoinMarketCap, Binance Square, Instagram | **Always manual** — a profile URL + self-reported follower/post counts | `SELF_REPORTED` account status, `PENDING → APPROVED/REJECTED` by an Admin |

**Confirmed definitively**: no X, Instagram, CoinMarketCap, or Binance Square API integration
exists anywhere in this codebase. `syncSocialMetricsFromApi` throws a `400` ("Automatic sync isn't
available for this platform yet") for any platform except `YOUTUBE` — there is no fetch/API-client
code for any of the others. An Admin-approved *manual* submission for these platforms still ends up
`SELF_REPORTED`, **never promoted** to an API-verified status — the code's own comment explains why:
*"still honestly SELF_REPORTED, never promoted to an API-verified status an admin's judgment call
can't actually back up."*

YouTube sync has a 1-hour per-platform cooldown and parses `/channel/UC...`, `/@handle`, and
`/user/Username` URL forms — deliberately **not** `/c/CustomName` vanity URLs (the code explains
why those can't be reliably resolved via this API).

**Evidence**: `SocialMetricSubmission.evidenceUrl` is optional and URL-only — no file-upload
support for social-metric evidence (unlike Phase 8's billing evidence, which does support file
uploads). A submission needs at least one of follower/following/post count; evidence is never
mandatory.

### Analytics & Impact Card

Analytics page is fully real, pulling only Admin-approved or YouTube-verified data — page copy
explicitly disclaims automatic fetching for anything else. Impact Card is a confirmed placeholder
(see §2).

### `CreatorScore` — schema exists, unused

The `CreatorScore` Prisma model exists with a doc comment stating no code writes to it and no
endpoint/screen reads from it. This matches this project's own documented, deliberate deferral of
scoring/commission logic (already recorded elsewhere in this repo's own docs as a provisional,
not-yet-agreed business rule) — a **verified existing limitation**, not a newly discovered gap.

---

## 7. Earnings, referrals and wallets

### Earnings / Payments

`Payment` model: `amountCents` (integer, minor-unit, never float), `currency` (defaults `USD`),
`status` (`PENDING → PROCESSING → PAID`, or `→ FAILED` from either state — all transitions enforced
server-side, not just in the UI), `txReference` (free-text, Admin-entered *after* a transfer
happened entirely outside this app — the model's own doc comment: *"never a signal that a transfer
was actually broadcast... this app never initiates blockchain transactions"*).

**Confirmed definitively**: nothing in the campaign/submission-approval code path ever writes a
`Payment` row automatically — an Admin always creates these by hand, and only an Admin can. Creators
have read-only access (`GET /me/earnings`, `GET /me/payments`) — no Creator-facing write route to
this model exists at all.

### Referrals

`CreatorReferral`: `referredCreatorId` is `@unique` at the database level — a creator can be
referred at most once, ever, enforced by the schema itself, not just application logic.
**No amount/commission/percentage field exists anywhere in this model** — confirmed by reading the
full model definition.

Redemption validation (`referrals.service.ts#redeemReferralCode`) blocks: already-attributed
(unique constraint + app check), self-referral, a mutual loop (B redeeming A's code when A was
already referred by B), and a double-click race condition (caught via Prisma's `P2002` duplicate
error, converted to a clean response rather than a crash).

### Wallets

`Wallet`: `address`, `network` (free-text string — deliberately not a hardcoded enum, since the
only stated network preference was never actually confirmed), `label`, `isPrimary`,
`verificationStatus` (`UNVERIFIED | VERIFIED` — **no verification mechanism exists**; this status is
record-keeping only right now).

**Confirmed definitively**: no field resembling a private key or seed phrase exists anywhere in
this model, and the Zod schemas validating wallet input only ever accept
address/network/label/isPrimary.

`address`/`network` are **immutable after creation** — the update schema deliberately excludes
them (code comment: *"fixing a typo means removing it and adding a new one... rather than silently
editing where a payout would go"*). Setting `isPrimary: true` transactionally un-primaries every
other wallet for that creator, so at most one wallet is ever primary at a time.

**Admin access to wallets is list-only** — there is no admin route to create, edit, or delete a
creator's wallet (confirmed by a test whose name states this literally: "has no route for an admin
to create, edit, or delete a creator's wallet").

### Summary: no money ever moves through this app

Across Payments, Referrals, and Wallets combined: no payment-gateway SDK, no blockchain/web3
library is imported anywhere in these modules. Every dollar/token amount that ends up in a
`Payment` row got there by an Admin typing it in after confirming a transfer happened somewhere
else entirely.

---

## 8. Notifications and account settings

**`NotificationType`** (9 values; only the first four ever fire for a Creator): `SUBMISSION_CREATED`
(to Admins, on a new/resubmitted piece of content), `SUBMISSION_REVIEWED` (to the Creator, on any
Admin or Brand decision — three distinct trigger points, see §5), `CAMPAIGN_SUBMITTED_FOR_REVIEW` /
`CAMPAIGN_REVIEWED` (Brand-side campaign-approval flow, not Creator-facing), and the five Billing
types (`INVOICE_ISSUED`, `INVOICE_VOIDED`, `PAYMENT_SUBMISSION_CREATED`, `PAYMENT_VERIFIED`,
`PAYMENT_REJECTED` — Brand/Admin only; a Creator has no billing access and never receives these).

**Delivery**: `createNotification`/`notifyAdmins` (`backend/src/utils/notifications.ts`) are a
plain database insert, wrapped in a try/catch that only logs and never throws (so a notification
failure can't break the action that triggered it). **Confirmed: no email, push, websocket, or SSE
exists anywhere in this mechanism.** The frontend polls every 45 seconds
(`notification-bell.tsx`) plus an immediate local refresh after the viewer's own actions — the
code's own comment states explicitly this is "not a websocket/SSE connection... no real-time
external infrastructure per the brief."

**Ownership**: every notification query is scoped by the session's own `userId`;
`markNotificationRead` returns `404` (not `403`) for a notification belonging to someone else —
the same anti-probing pattern used throughout this backend.

**Account settings**: Creators have no separate "Account" page — password change lives on the
Profile page itself (`<ChangePasswordForm />`). Behavior matches §3's password-change description
exactly (same shared backend logic for all three roles).

---

## 9. Backend architecture and security

### Methodology

Every Creator-facing route file was checked for `requireAuth`/`requireRole` wiring, and every
privileged write was traced back to how it establishes *whose* data it's touching.

### Role-gating

Both Creator-facing routers apply `requireAuth, requireRole("CREATOR")` **once, at the router
level** (`creators.routes.ts`, `creator-campaigns.routes.ts`) — not per individual route, so there's
no route that could be accidentally left unprotected.

### Ownership pattern — consistently correct

The session's own `userId` is the only source of truth for "which creator is this." Two near-
identical helpers (`getOwnCreatorProfileIdOrThrow` in `backend/src/utils/session-profile.ts`, and a
locally-scoped equivalent inside `creators.routes.ts`) resolve the caller's own `CreatorProfile.id`
from the session — **never from any request body or URL parameter**. Every privileged write
(withdraw an application, edit/remove a wallet, submit content) re-fetches the target row and
checks `row.creatorProfileId !== callerCreatorProfileId → 404` before doing anything — the uniform
404-not-403 pattern used everywhere in this codebase, so a Creator probing a guessed ID learns
nothing about whether it exists.

**One minor, non-security inconsistency found**: the deliverables-list route
(`creator-campaigns.routes.ts`) returns `403` ("You are not an active participant") instead of the
`404` pattern used everywhere else. Since the campaign itself is already visible/discoverable at
that point (it's `ACTIVE`), this doesn't leak any other creator's private data — it's a cosmetic
status-code inconsistency, not a vulnerability.

### File upload/download surface reachable by Creators

**None exists.** Submissions are URL-only; social-metric evidence is URL-only
(`evidenceUrl: z.string().url().optional()`) — neither module imports `multer`. The only
file-upload/download surface in this entire backend is Phase 8's Billing payment-evidence system,
which is `requireRole("BRAND")`/`requireRole("ADMIN")`-gated — a Creator session cannot reach it at
all.

### Cross-creator data exposure

No Creator-facing route returns a list of other creators' private fields (email, wallet address,
payment amounts). There is no creator-to-creator discovery endpoint in the Creator-facing surface
at all — every route is scoped to `/me/...`. Admin's own creator-directory endpoints are separately
role-gated and not reachable by a Creator session.

### Conclusion

**No genuine vulnerability was found** in the Creator-facing backend surface after checking every
write path's ownership resolution. The one historical issue found (Brand seeing an Admin's private
review rounds) is evidenced in the code as **already fixed**, with the fix's own rationale left in
a comment — a sign of a team that caught and corrected a real leak, not evidence of a currently
open one.

---

## 10. Complete Creator journey

```
Visitor
   │
   ├─► registers (email/password, instantly onboarding-complete)
   │        or
   └─► signs in with Google (first time → onboarding incomplete)
             │
             ▼
   RouteGuard redirects every /app/creator/* route to Profile
   until country/region + an X link are both on file
             │
             ▼
          Profile complete → full portal access
             │
             ▼
   Campaign discovery (ACTIVE campaigns only, browsed on the Campaigns page)
             │
             ▼
          applies to a campaign (blocked if deadline passed or already applied)
             │
   ┌─────────┼──────────────────┐
   ▼         ▼                  ▼
REJECTED  WITHDRAWN          ACCEPTED
 (end,     (creator's own      │   — no notification fires for either
 no         choice, only       │     acceptance or rejection (confirmed gap, §11)
 notice)    while PENDING)     ▼
                          CampaignParticipant created
                                │
                                ▼
                     sees assigned Deliverables
                                │
                                ▼
                     submits content (URL + platform)
                                │
                     Admin reviews ──┬─► APPROVED (end — no further Creator action)
                                      ├─► REJECTED (end)
                                      ├─► REQUEST_CHANGES ──► resubmit (new version) ──► back to review
                                      └─► FORWARD_TO_BRAND (only if campaign requires it)
                                               │
                                      Brand reviews ──┬─► APPROVED (end)
                                                       ├─► REJECTED (end)
                                                       └─► REQUEST_CHANGES ──► resubmit ──► back to review
                                │
                                ▼
                     (separately, at any time) an Admin may later
                     create a Payment record reflecting money sent
                     outside the app — Creator sees it on Earnings,
                     never triggered automatically by approval
```

**Where the journey currently stops or needs manual intervention:**
- Acceptance/rejection of an application is **silent** — the Creator must manually revisit "My
  Applications" to find out (§4, §11 — P1).
- A completed campaign never changes a participant's own status away from `ACTIVE` (`COMPLETED` is
  a dead enum value) — there's no programmatic "this is now in your history, not active" signal
  (§4, §11 — P2).
- Payment is **always** a separate, manual, later Admin action — there is no automatic linkage from
  "submission approved" to "payment created." This is a confirmed, deliberate design (not a bug),
  consistent with this project's broader "no automatic money movement" policy.
- Eligibility is never programmatically enforced at application time — any Creator can apply to any
  `ACTIVE` campaign before its deadline, regardless of the campaign's stated criteria (§4, §11 —
  requires confirmation).

---

## 11. Limitations and improvement opportunities (prioritized)

### P1 — Essential Creator experience gaps

**P1-1. No notification when a campaign application is accepted or rejected.**
- **What happens now**: `decideApplication` writes an audit-log entry but never calls
  `createNotification`. A Creator only finds out by manually reopening "My Applications."
- **What should happen**: a notification (reusing the existing, already-working
  `createNotification` mechanism — no new infrastructure needed) when an application is accepted
  or rejected.
- **Why it matters**: this is the single biggest "did I get in?" moment in the whole Creator
  journey, and it's currently silent.
- **Confirmed or recommendation**: **confirmed** (grepped every notification call site in the
  campaigns module; none exists for this event).
- **Requires client confirmation?** No — this is a straightforward completion of an existing,
  already-proven pattern, not a new business decision.

**P1-2. Zero frontend automated test coverage for any Creator-specific page or component.**
- **What happens now**: of 12 total frontend test files in this repository, none touches any file
  under `src/pages/creator/` or `src/features/{campaign-management,social,finance}/components/creator/`.
  Backend coverage for the same features is strong (see §12) — this is specifically a frontend gap.
- **What should happen**: at minimum, tests for the campaign application flow, the submission
  form, and the wallet/referral forms — the highest-value, highest-risk-of-regression Creator UI.
- **Why it matters**: a frontend regression in any of these flows would not be caught by CI today.
- **Confirmed or recommendation**: confirmed (direct file-listing comparison).
- **Requires client confirmation?** No — this is an engineering-quality gap, not a product decision.

### P2 — Important usability and workflow improvements

**P2-1. `ParticipantStatus.COMPLETED` is a dead enum value.**
- **What happens now**: nothing ever sets it; a participant stays `ACTIVE` forever, even in a
  campaign that's since reached `COMPLETED` status.
- **What should happen**: either wire it up (set participants to `COMPLETED` when their campaign
  completes) or remove the unused value to avoid confusion — a decision between those two, not
  something to guess at.
- **Why it matters**: there's currently no way to distinguish "actively participating" from
  "participated in a campaign that's now over" from the data alone.
- **Confirmed or recommendation**: confirmed dead code; the *fix* is a recommendation.
- **Requires client confirmation?** Yes — whether "completed" should mean anything distinct from
  "active" is a product question.

**P2-2. No real browser-based (manual or Playwright) QA evidence exists for any core Creator
business feature.**
- **What happens now**: applying to a campaign, submitting content, submitting social metrics, and
  viewing earnings/referrals/wallet have never been exercised in a real running browser in any
  QA pass found in this repository's history — all existing browser-QA evidence covers Billing,
  Remember Me, and Portal Navigation specifically.
- **What should happen**: a real-browser pass through the full Creator journey before treating it
  as production-ready, the same way other phases of this project have done.
- **Why it matters**: automated/unit test passes do not prove the actual rendered UI works —
  this project's own established practice (seen in every other phase) is to also verify in a real
  browser.
- **Confirmed or recommendation**: confirmed absence of evidence (not proof of a bug, just proof
  this specific verification step hasn't happened yet).
- **Requires client confirmation?** No — purely a QA-process gap.

**P2-3. Eligibility criteria are never programmatically enforced.**
- **What happens now**: `eligibilityCriteria`/`targetPlatforms` are free-text/descriptive fields
  shown to the Creator; nothing blocks an application that doesn't actually meet them.
- **What should happen**: unclear — this may be entirely intentional (there's no reliable, free
  way to verify most eligibility criteria against real data for most platforms), or it may be a
  gap worth a lighter-weight check (e.g., platform match only).
- **Why it matters**: Admins currently rely entirely on manual judgment at acceptance time.
- **Confirmed or recommendation**: confirmed current behavior; whether it's a *problem* is
  unconfirmed.
- **Requires client confirmation?** **Yes, explicitly** — this is exactly the kind of business rule
  this project's own conventions say should never be invented without client sign-off.

**P2-4. No visible error state for several Creator pages' primary data fetch.**
- **What happens now**: Overview/Earnings/Referrals/Wallet/Analytics have no `.catch()`-driven
  error UI — only the campaign-detail page does.
- **What should happen**: a consistent "couldn't load this — try again" state across all pages,
  matching the one page that already has it.
- **Confirmed or recommendation**: confirmed via source inspection; impact not confirmed via
  browser testing (see §12).
- **Requires client confirmation?** No.

### P3 — Nice-to-have enhancements

**P3-1.** Minor `403`-instead-of-`404` inconsistency on the deliverables-list route (§9) — a code
consistency nit, not a security issue.

**P3-2.** Registration form has no UI for the optional non-X social accounts the backend schema
already supports — low-value, since Creators can add these from the Profile page after registering
anyway.

**P3-3.** Impact Card remains a placeholder — already an explicitly documented, intentional,
not-yet-scheduled deferral elsewhere in this project's own docs, not a newly discovered gap.

### Explicitly NOT recommended

Per the task's own instruction not to recommend features just because other platforms have them,
and respecting the project's zero-paid-services constraint: **no** recommendation is made here to
add automated X/Instagram API verification, real-time (websocket) notifications, email/push
notifications, or any commission/reward-calculation logic. All four would either cost money this
project is constrained against spending, or require a product decision (how is a reward calculated?)
that has never been made — consistent with this project's own established "don't invent
unconfirmed business rules" principle, already evidenced throughout the codebase itself (e.g.
`referrals.service.ts`'s own top-of-file comment stating no commission is calculated anywhere in
this module).

---

## 12. Testing and evidence

### Backend (23 test files total, `backend/tests/`)

Creator-relevant files and what they verify:

- **`campaigns-creator.test.ts`** (20 tests) — discovery visibility rules (ACTIVE-only, DRAFT 404s,
  a paused/completed campaign remains visible only to its own participants), the full application
  lifecycle (apply/duplicate-rejected/deadline-rejected/withdraw/accept-creates-participant/
  reject-creates-nothing/double-decision-rejected), and the full submission lifecycle (visibility
  gated on participation, cross-campaign-deliverable rejection, duplicate-while-pending rejection,
  resubmission preserving version history, direct admin approval when no brand step is required).
- **`campaigns-isolation.test.ts`** (6 tests) — specifically cross-creator/cross-role boundary
  cases: one creator cannot read or act on another's application/submission; role can't be smuggled
  via request body.
- **`campaigns-admin.test.ts`** (12), **`campaigns-brand.test.ts`** (12),
  **`campaigns-brand-review.test.ts`** (23) — Admin/Brand sides of the same workflow.
- **`social-accounts.test.ts`** — ownership/validation of social links, the statistics-history
  regression suite (pending/rejected/approved submissions all remain visible, survive unrelated
  profile edits, never leak cross-creator), manual-submission rules (always `PENDING`/
  `SELF_REPORTED`, never auto-approved), and the full admin-review lifecycle (approve/reject,
  double-review blocked, role isolation).
- **`payments.test.ts`** (18), **`referrals.test.ts`** (13), **`wallets.test.ts`** (12) — ownership
  isolation, duplicate/self-referral/mutual-loop prevention, invalid status-transition rejection,
  wallet-address immutability, single-primary enforcement, and (for wallets) explicit confirmation
  that no admin write route exists at all.
- **`youtube-sync.test.ts`**, **`notifications.test.ts`**, **`auth.test.ts`**,
  **`auth-google.test.ts`**, **`remember-me.test.ts`**, **`account-status.test.ts`**,
  **`auth-password-change.test.ts`** — cover the respective areas described in §3/§6/§8 in depth
  (exact scenario counts given in those sections' source forks; all were read directly, not
  inferred from file names alone).

### Frontend (12 test files total, across `src/`)

**Zero of these files touch any Creator-specific page or component.** All 12 are either portal-
shell/auth infrastructure shared across all roles (`route-guard.test.tsx`, `auth-provider.test.tsx`,
`app-navigation.test.ts`, `portal-sidebar.test.tsx`, `portal-mobile-drawer.test.tsx`,
`account-menu.test.tsx`, `login-page.test.tsx`) or Brand/Admin-only Billing tests
(`admin-invoice-form.test.tsx`, `admin-submissions-panel.test.tsx`, `invoice-status-badge.test.tsx`,
`submit-payment-proof-form.test.tsx`, `invoice-form-schema.test.ts`).

**Creator-specific files with no test coverage at all**: every one of the 9 pages in §2's
inventory, and every component under `src/features/{campaign-management,social,finance}/components/creator/`.

### Browser-level QA

No evidence exists anywhere in this repository's history of a real-browser pass through any
Creator-specific business feature (campaign application, content submission, social-metrics
submission, earnings/referrals/wallet viewing). Every real-browser QA pass found in this project's
history covered Billing, Remember Me, or Portal Navigation — none of them exercised the Creator
side of the campaign/submission workflow. **This report does not claim any Creator feature was
browser-tested — only that source code and backend tests were inspected.**

### A note on `CLAUDE.md`'s own "Known limitations" section

This file's current text states frontend coverage as "17 tests" and backend as "234 tests," and
claims browser testing "could not be completed... Playwright's Chromium download stalled with no
network route." Both figures are **stale** relative to the current repository state (more test
files now exist than that note describes, and a cached Chromium binary has since been used for real
browser QA in other phases of this project). It also still states *"No... notification system
(email or in-app) exist yet"* — **this is incorrect**: a working in-app notification system exists
right now, with its own passing test suite (§8, `notifications.test.ts`). Per this task's explicit
instruction not to modify existing documentation, **this discrepancy is reported here but was not
corrected** — it should be addressed as a follow-up documentation update, separately authorized.

---

## 13. How to read this report

Every claim above falls into one of five categories, used consistently throughout:

- **Verified existing behavior** — confirmed by reading the actual current source/schema/test, with
  a file cited.
- **Existing limitation** — a gap that's already known and intentionally deferred elsewhere in this
  project's own documentation (not something this audit is newly surfacing as a surprise).
- **Confirmed defect** — a verifiable gap between what the code does and what it should reasonably
  do, with direct evidence (e.g. P1-1, P1-2).
- **Suggested improvement** — this audit's own recommendation, not yet validated against any
  product requirement.
- **Unconfirmed assumption / requires client confirmation** — explicitly flagged wherever the code
  doesn't settle a product question (e.g. P2-1, P2-3).

No frontend or backend code, database record, schema, migration, configuration, or existing
documentation file was modified in the course of producing this report. No test or dev/QA account
was created or deleted. Nothing was committed, pushed, or deployed.
