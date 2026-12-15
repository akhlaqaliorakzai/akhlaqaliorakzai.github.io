# Social Accounts, Authentication & Analytics (Phase 3)

Status: **implemented and tested**, not a proposal. Extends the real Phase 1 auth foundation
(`docs/BACKEND_ARCHITECTURE_DECISION.md`) and sits alongside the real Phase 2 campaign system
(`docs/CAMPAIGN_SYSTEM.md`). Covers: Sign in with Google (Creator accounts), the researched and
**deliberately-not-implemented** X sign-in/statistics, and the manual social-statistics
submission + Admin review workflow that exists specifically because no platform's API gives this
app real numbers for free.

## 1. Feasibility research — what's actually free

This is the research that was done *before* writing any code, against each provider's own current
documentation/pricing (not third-party guides), per the zero-paid-services policy.

### Google — fully free

- **Sign-in UI**: Google Identity Services (GIS), the current (non-deprecated) web library —
  loaded via `<script src="https://accounts.google.com/gsi/client">`, no npm package needed on the
  frontend. Renders Google's own official button (automatically brand-compliant).
- **Token verification**: `google-auth-library` — Google's own official, open-source
  (Apache-2.0), free Node.js package. `OAuth2Client#verifyIdToken()` validates the JWT signature,
  `aud` (audience — must equal our Client ID), `iss` (issuer — must be Google), and `exp`
  (expiration) entirely locally/via Google's public signing keys — no per-call billing of any
  kind.
- **Credentials**: a Google Cloud **OAuth 2.0 Client ID** (Web application type) from
  https://console.cloud.google.com/auth/clients. Creating one does not require a billing account
  — see `docs/LOCAL_SETUP.md` for the exact steps.
- **Conclusion**: implemented for real, not mocked.

### X (Twitter) sign-in — researched, genuinely not free, NOT implemented

Per X's own current documentation (`docs.x.com`) and the current X API pricing page:

- OAuth 1.0a is disabled for newly created apps (retiring March 31, 2027) — a new integration has
  to use **OAuth 2.0 Authorization Code Flow with PKCE**, which this research confirmed is correct
  to target.
- The authorize + token-exchange steps themselves (`https://x.com/i/oauth2/authorize`,
  `POST https://api.x.com/2/oauth2/token`) are not separately billed.
- **However**, completing a login requires knowing *who* just authenticated — their X user id and
  handle — which requires calling `GET /2/users/me` (scopes `users.read` + `tweet.read`). As of
  X's pricing changes effective **February 6, 2026**, the free tier was discontinued for newly
  created developer apps; all API access (including this exact "user read"/"profile lookup" call)
  is now pay-per-use, billed at **$0.010 per user read**, with free access reserved for X's
  own case-by-case "public utility app" exemption (which this project does not qualify for, and
  was not applied for).
- The same `GET /2/users/:id` call (with `user.fields=public_metrics`) is also the only way to
  fetch follower/following/post counts — so X statistics are blocked by the exact same billable
  endpoint as X sign-in.
- **Conclusion, per the brief's explicit instruction**: do not implement a "free" version that
  secretly incurs a charge. **No X OAuth code was written.** `GET /api/auth/providers` reports
  `x.enabled: false` with this exact reason in the response body, and the frontend renders a real,
  clearly-labelled disabled button (`XSignInButton`) — never a fake/simulated one. If the client
  later approves this as a recurring operating cost, the architecture (provider-aware
  `ExternalAuthAccount`, platform-aware `CreatorSocialAccount`) was deliberately built so adding it
  is additive, not a restructure.

No request was ever made to any X API endpoint during this work, billable or not.

## 2. Architecture

### New Prisma models (`backend/prisma/schema.prisma`)

| Model | Purpose |
|---|---|
| `ExternalAuthAccount` | One row per (provider, external account) a User signed in with. `@@unique([provider, providerUserId])` is the actual constraint preventing the same Google identity from attaching to two different Users. |
| `SocialMetricSubmission` | One creator-submitted statistics entry (followers/following/posts/evidence link), pending or already given Admin review. |

New enums: `AuthProvider` (`GOOGLE` only — no `X` member exists, because nothing implements it),
`SocialMetricSource` (`SELF_REPORTED` | `API_VERIFIED` — nothing in this phase ever sets the
latter), `MetricReviewStatus` (`PENDING` | `APPROVED` | `REJECTED`).

Extended `SocialAccountStatus` enum (on the pre-existing `CreatorSocialAccount` model) from
Phase 1's `PROFILE_SUBMITTED | CONNECTED | VERIFIED` to
`PROFILE_SUBMITTED | SELF_REPORTED | OAUTH_CONNECTED | OWNERSHIP_VERIFIED | METRICS_API_VERIFIED`
(the two unused Phase 1 values were renamed, not left stale, since nothing had ever set them —
confirmed by querying the real dev/test databases before writing the migration). Only
`PROFILE_SUBMITTED` and `SELF_REPORTED` are ever actually set by any code in this phase; the other
three exist for a future real OAuth platform connection and are a documented aspiration, not a
working feature.

Two existing columns became **nullable**, both safely (no existing non-null data is touched; this
only relaxes what's accepted going forward):

- `User.passwordHash` — a Google-only Creator has no password at all, not an empty one.
  `authenticate()` (`backend/src/modules/auth/auth.service.ts`) treats `null` the same as "wrong
  password," never as a bypass.
- `CreatorProfile.countryRegion` — unknown until a Google-first Creator completes onboarding (see
  §5). Email/password registration still requires it up front, unchanged.

`CreatorSocialAccount` also gained `platformUserId` and `lastSyncedAt` (both nullable, both
unused in this phase) — reserved for a real future platform OAuth connection, so the schema
doesn't need reshaping again if one is ever activated.

Migration: `backend/prisma/migrations/20261215120000_add_social_auth_and_metrics/migration.sql`,
hand-authored for the same sandbox-specific reason as the two earlier migrations in that folder
(see that file's header and `CLAUDE.md`'s "Backend" section) — nothing here drops or truncates any
existing table or row.

### Backend modules

- `backend/src/modules/auth/google.service.ts` — `verifyGoogleIdToken()` (wraps
  `google-auth-library`, rejects on bad signature/audience/issuer/expiry/unverified-email) and
  `findOrCreateOrLinkGoogleUser()` (the find-or-create-or-link decision logic, §3).
- `backend/src/modules/auth/auth.routes.ts` — adds `POST /api/auth/google` and
  `GET /api/auth/providers` (public, see §4).
- `backend/src/modules/social/` — `social.schemas.ts` / `social.service.ts` (own-account
  upsert, metric submission/listing, admin review) and `admin-social-metrics.routes.ts`.
- `backend/src/modules/creators/creators.routes.ts` — extended with `/me/social-accounts*` and
  `/me/metrics` routes, all scoped to `req.user.id` exactly like the pre-existing `/me` route (see
  `docs/SECURITY_AND_PRIVACY.md`).

### Frontend

- `src/features/auth/components/google-sign-in-button.tsx` — loads the GIS script lazily (only
  when a button actually needs it, not from `index.html`) via
  `src/hooks/use-google-identity-script.ts`, renders Google's own button, and hands the raw ID
  token to `useAuth().loginWithGoogle()` — it never decodes or trusts the token itself; the
  backend is the only thing that verifies it.
- `src/features/auth/components/x-sign-in-button.tsx` — always-disabled, real (not fake) button
  with the reason from `GET /api/auth/providers`.
- `src/features/social/` — status badges, profile-edit form, per-platform social account card
  (profile URL + statistics submission + history), analytics trend chart.
- `src/pages/creator/creator-profile-page.tsx` (now real, replacing the Phase 1 placeholder),
  `src/pages/creator/creator-analytics-page.tsx` (new), `src/pages/admin/admin-social-metrics-page.tsx`
  (new).
- `src/types/social.ts` — mirrors the backend shapes, deliberately **not** re-exported from
  `types/index.ts`'s barrel, same reason as `types/campaign-management.ts`: avoiding any future
  naming ambiguity. Its `platform` field reuses `CampaignPlatform` from
  `types/campaign-management.ts` rather than defining a third near-duplicate of the same backend
  `SocialPlatform` enum.

## 3. Google sign-in: the account logic

`findOrCreateOrLinkGoogleUser()` has exactly three branches, and only one of them can ever create
a new account:

1. **Known Google subject** (an `ExternalAuthAccount` row already has this `sub`) → sign into the
   linked user.
2. **Unknown subject, but an existing User with the same email has role ADMIN or BRAND** →
   rejected outright (`409`). Never signed in, never duplicated, never linked. The only way into
   an Admin or Brand account remains that account's existing sign-in method.
3. **Unknown subject, existing User with the same email has role CREATOR** → linked. This is safe
   specifically because `verifyGoogleIdToken()` already required Google's own `email_verified`
   claim to be true — that cryptographic proof-of-ownership from Google, not merely "the strings
   match," is what makes this safe. An `EXTERNAL_ACCOUNT_LINKED` audit log entry is written.
4. **Unknown everywhere** → a brand-new `role: CREATOR` User + `CreatorProfile` is created, with
   `passwordHash: null` and no `countryRegion` (see §5). There is no branch anywhere in this
   function — or anywhere else in the codebase — that sets `role: ADMIN` or `role: BRAND`.

## 4. `GET /api/auth/providers`

Public, unauthenticated. Lets the frontend render a real working button, a real disabled button,
or a real "not configured" message — never a broken or fake one:

```json
{
  "google": { "enabled": true },
  "x": { "enabled": false, "reason": "X sign-in requires a billable X API user-lookup call..." }
}
```

`google.enabled` reflects whether `GOOGLE_CLIENT_ID` is actually set on the backend (optional env
var — unlike `SESSION_SECRET`/`CSRF_SECRET`, its absence doesn't stop the server from starting;
`POST /api/auth/google` just returns a clear `503` instead).

## 5. Creator onboarding after Google sign-up

Email/password registration already requires `countryRegion` and an X profile URL up front
(unchanged). Google doesn't provide either, so a Google-first Creator starts with both missing.
`GET /api/creators/me` returns a computed `onboardingComplete: true/false` (true once
`countryRegion` is set **and** an `X` `CreatorSocialAccount` row exists) — purely informational in
this phase. `OnboardingBanner` (creator profile page) surfaces this as a prompt. **Nothing in this
phase hard-gates any existing campaign feature on this flag** — that was a deliberate scope
decision (see §8) to avoid changing behavior for already-working flows; it's a visible nudge, not
an enforcement point.

## 6. Social account lifecycle & manual statistics

`CreatorSocialAccount.status` only ever moves `PROFILE_SUBMITTED → SELF_REPORTED` (on an admin
approving a submitted statistics entry for that platform) in this phase. `OAUTH_CONNECTED` /
`OWNERSHIP_VERIFIED` / `METRICS_API_VERIFIED` are reserved, unused values — do not infer a working
OAuth connection or API verification from their mere presence in the enum.

Manual statistics workflow (`SocialMetricSubmission`):

- A Creator adds/edits a profile URL per platform (`PUT /api/creators/me/social-accounts/:platform`).
- They submit numbers they can see on their own profile (`POST .../metrics`) — always
  `source: SELF_REPORTED`, always starts `status: PENDING`. An optional `evidenceUrl` lets them
  link to an already-hosted screenshot; **this project has no file upload/storage pipeline**, so
  there is no "attach a file" control — adding one would mean standing up a storage service, which
  is out of scope for the zero-paid-services policy without a specific free option chosen and
  confirmed.
- An Admin reviews (`GET/POST /api/admin/social-metrics*`) and approves or rejects, with an
  optional note. **Approving never changes `source` to `API_VERIFIED`** — an admin-approved
  self-reported number is still self-reported data an admin found credible, not a fact the system
  independently confirmed. Every submission (approved, rejected, or pending) is preserved
  permanently — nothing is overwritten or deleted on review.
- The Creator analytics page (`GET /api/creators/me/metrics`) only ever shows the **latest
  APPROVED** submission per platform — a rejected or still-pending number is never presented as
  the creator's current statistic. A trend chart only renders when there are ≥2 real approved
  historical submissions; otherwise a plain "not enough history yet" message shows instead of a
  fabricated or interpolated chart.

## 7. Security

- Every external identity token is verified **server-side** (`verifyGoogleIdToken`) — the backend
  never trusts anything the frontend claims about who the user is.
- Role assignment is never client-influenced: Google sign-in's create-branch hardcodes
  `role: "CREATOR"`; there is no request field anywhere that can set a role.
- `GET/PUT/POST /api/creators/me*` routes all resolve the acting Creator from
  `req.session.userId` (never a client-supplied id) — structurally identical to the Phase 1/2
  pattern (`docs/SECURITY_AND_PRIVACY.md`), so a Creator can never read or modify another
  Creator's social account, submission, or review status.
- `POST /api/admin/social-metrics/:id/review` is `requireAuth + requireRole("ADMIN")` — verified by
  tests that a Creator or Brand session gets `403`.
- No access/refresh token of any kind is stored for Google — `verifyIdToken` only needs the
  short-lived ID token itself, which is never persisted (only the derived `sub`/`email` are kept,
  in `ExternalAuthAccount`).
- `POST /api/auth/google` is covered by the same `authRateLimit` as `/login`/`/register`.
- No secrets, tokens, or ID-token contents are ever written to logs or audit entries — audit
  metadata is limited to `{ provider: "GOOGLE" }` / `{ decision }`, never the token or payload.

## 8. Environment variables

| Variable | Where | Required? |
|---|---|---|
| `GOOGLE_CLIENT_ID` | `backend/.env` | Optional — absence disables Google sign-in cleanly (see §4) |
| `VITE_GOOGLE_CLIENT_ID` | frontend `.env.local` | Optional, same value as above — public identifier, not a secret |

See `docs/LOCAL_SETUP.md` for how to obtain a real value (free, no billing account).

## 9. Testing

`backend/tests/auth-google.test.ts` (18 tests) and `backend/tests/social-accounts.test.ts` (23
tests) — all against the real test Postgres database, `google-auth-library`'s `OAuth2Client`
mocked via `vi.mock` so **no test ever makes a real network call to Google, and none makes any
call to X at all** (there's no X code to call). Covers: first-time registration, returning login
(no duplication), invalid/expired/bad-audience token rejection, unverified-email rejection,
secure linking to an existing Creator, hard rejection of linking to an existing Admin/Brand,
deactivated-account rejection, existing password auth continuing to work, a Google-only account
correctly failing a password-login attempt, social-account ownership isolation between creators,
URL/platform validation, manual metric submission/history/admin-review/approval-rejection,
role-gating (`403` for Creator/Brand attempting admin review, `401` unauthenticated), a creator's
own statistics history (pending/rejected/approved) appearing correctly on profile fetch, and
genuine concurrent-request races for the same Google identity (both new-account creation and
linking-to-existing-Creator) resolving safely without duplicate records — see §12. Full backend
suite: **126 passed** (85 Phase 1/2 + 41 new). Frontend: **17 passed** (two pre-existing nav-count
assertions updated to match the two new real nav items — Creator "Analytics", Admin "Social
statistics" — everything else unchanged).

## 10. Known limitations

- No automated frontend component tests were added for the new Google button, profile page, or
  admin review screen — verified via clean `tsc -b`, `vite build`, `eslint`, and the backend's
  real-HTTP-level coverage of every endpoint these screens call. Open `npm run dev` (both apps) in
  a real browser with real Google credentials configured before sign-off to confirm the
  interactive GIS button flow end-to-end (this could not be done in this sandboxed environment —
  see the equivalent Playwright limitation already noted in `CLAUDE.md`).
- The "disabled because `GOOGLE_CLIENT_ID` is unset" code path (`POST /api/auth/google` → `503`)
  is reasoned through in code review but not covered by an automated test, because the whole test
  suite runs against one fixed `.env.test` that has a value set — exercising the unset case would
  need a second, differently-configured test process. Documented honestly rather than silently
  skipped.
- No file-upload pipeline exists for statistics evidence — only a link field. See §6.
- `participantLimit`/campaign-related limitations are unchanged and still tracked in
  `docs/CAMPAIGN_SYSTEM.md` — this document only covers what Phase 3 actually touched.

## 11. Decisions that still need client confirmation

- **Is it acceptable that a Creator who signs up via Google starts without a country/region or X
  profile, completing them later** (rather than forcing that through a mandatory extra step
  immediately after their first Google sign-in)? Current behavior: yes, deferred, surfaced as a
  dismissible prompt, never blocking.
- **Should "complete onboarding" ever hard-block access to campaign features** (e.g. can't apply to
  a campaign without a country/region on file)? Not implemented in this phase — flagged, not
  guessed.
- **Is $0.010/user-read + the equivalent per-tweet-read pricing ever an acceptable recurring cost**
  to the client, which would justify actually building X sign-in/stats on top of the
  already-platform-aware architecture? No action taken either way — this is a budget decision, not
  an engineering one.
- **Is the "evidence = a link to an existing public screenshot" compromise acceptable**, or does
  the client want real file upload support for statistics evidence (which would require choosing
  and standing up a specific free-tier storage option, not something to pick unilaterally)?

## 12. Post-launch audit fixes

An independent code review after the initial Phase 3 checkpoint found two confirmed MEDIUM-severity
issues and one LOW-severity type-accuracy issue, all fixed in a follow-up commit:

- **Creator statistics history wasn't loading on the Profile page.** `GET`/`PATCH /api/creators/me`
  used a shallow `socialAccounts: true` include, which doesn't nest `metricSubmissions` — so a
  returning creator only ever saw submissions they'd made in the *current* browser session. Fixed
  by nesting the same `metricSubmissions` shape `/me/social-accounts` already used (now a shared
  `SOCIAL_ACCOUNT_METRICS_INCLUDE` constant in `social.service.ts`), so one request to `/me`
  correctly returns the real pending/rejected/approved history — no second request added.
- **A race on concurrent Google sign-ins for the same identity could surface as a raw 500.**
  Neither `ExternalAuthAccount` create path in `google.service.ts` caught Prisma's `P2002` — a
  double-click, two open tabs, or two near-simultaneous requests for the same Google subject would
  have one succeed and the other throw uncaught. The database's unique constraint always prevented
  an actual duplicate account; this only changed what the *losing* request saw. Fixed by catching
  `P2002` on both paths and re-resolving to the identity the winning request just committed,
  verifying it belongs to the expected user before returning it.
- **Three TypeScript declarations still said `countryRegion: string`** (`CampaignApplication`/
  `CampaignParticipant.creatorProfile` in `types/campaign-management.ts`, `AdminCreatorListItem` in
  `admin-directory.service.ts`) after the schema change in §2 made it nullable. No runtime defect
  existed (the two render sites use direct JSX expressions, which render `null` as nothing, not the
  text "null") — corrected to `string | null` to match real API responses.
