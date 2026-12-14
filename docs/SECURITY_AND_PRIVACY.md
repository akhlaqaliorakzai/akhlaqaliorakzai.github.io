# Security & Privacy Requirements

Status: proposal for review. The current app has no auth, no backend, and no private data
(`PROJECT_AUDIT.md`), so everything below is a greenfield requirement, not a gap-fix.

The single most important failure mode to design against, explicitly named in the brief: **a
brand seeing another brand's campaign data, or anyone seeing a creator's private information
they haven't agreed to expose.** Every section below is written with that failure mode in mind.

## 1. Role-based access control (RBAC)

- Roles (`creator`, `brand`, `admin`) are a **server-side claim**, issued at login and verified
  on every request. The frontend route guards proposed in `SYSTEM_ARCHITECTURE.md` are a UX
  convenience (don't show a brand the admin nav) — they are **not** the security boundary. The
  real boundary is server-side authorization on every API call.
- **Default-deny, not default-allow**: every new API endpoint should start with "who is allowed
  to call this and for which records" answered explicitly, not discovered by what the frontend
  happens to send it.
- Ownership scoping must be enforced **on the server**, keyed off the authenticated session —
  never off an ID the client passes. Concretely: a brand calling "get my campaigns" must have
  that query implicitly filtered to `WHERE brandId = session.brandId` server-side; it should be
  structurally impossible to pass a different `brandId` and get another brand's data back, even
  by directly calling the API with a crafted request (not just by clicking around the UI).
- Whether `admin` needs internal sub-permissions (e.g. a support agent who can view but not
  issue payouts) is an open question (`OPEN_CLIENT_QUESTIONS.md`); the role model should be
  structured so that adding permission tiers later doesn't require redesigning the whole
  authorization layer (i.e., check permissions, not just role name, even if today every admin
  has every permission).

## 2. Authentication

- X is the client's stated preferred authentication method for creators, **subject to the
  feasibility findings in `INTEGRATION_FEASIBILITY.md`** — OAuth login itself is the
  lower-risk part of X integration; this should not be blocked on the harder analytics-API
  question.
- Brands and admins need their own login path — brands are onboarded by Creator League, not
  self-registering, so brand accounts are likely created by an admin action with a secure
  invite/first-login flow (e.g. a time-limited invite link to set credentials), rather than an
  open signup form.
- Session handling should use short-lived access tokens + refresh, with server-side ability to
  revoke a session immediately (needed for "suspend this creator/brand" admin actions to take
  effect without waiting for a token to naturally expire).
- Passwords, if used anywhere (e.g. brand/admin login), must be hashed with a modern algorithm
  (e.g. bcrypt/argon2) — never stored in any reversible form.

## 3. Social account authorization & token storage

- OAuth access/refresh tokens for any connected platform (X, Instagram, YouTube, and whatever
  is resolved for CMC/Binance Square) must be stored **encrypted at rest**, in a secrets-capable
  store, never in a plain database column and never logged.
- The data model already separates `SocialAccountAuthorization` (holds the token *reference*)
  from `SocialAccount` (the public-facing "connected platform" record) — this is deliberate:
  nothing about a creator's displayed profile should require any code path to touch the raw
  token.
- No portal UI — creator, brand, or admin — ever renders a raw token, client secret, or API key.
  Admin's "social account" view should show derived status (connected / needs reauth / revoked),
  not the underlying credential.
- Platform API keys/secrets for the app itself (the X app's client secret, Meta app secret,
  Google OAuth client secret, etc.) belong in server-side environment/secrets configuration,
  never in frontend code or a committed file — this app currently has zero secrets in it
  (`PROJECT_AUDIT.md`), and that must stay true; nothing platform-credential-shaped belongs in
  the React app.

## 4. Creator privacy

- A creator's `countryRegion`, raw analytics snapshots, wallet address, payment history,
  referral earnings, and score calculation detail are **creator-private + admin-only** by
  default (per `DATA_MODEL.md`) — nothing in that list is shown on the public `/creators/:slug`
  profile or the Impact Card unless the creator explicitly opts it in (and even then, wallet
  address and payment data are excluded from the Impact Card by hard constraint, not by
  creator choice — see §7).
- A creator should be able to see exactly what a brand can see about them for a given campaign,
  and that view should match what's actually exposed — no silent extra fields visible only to
  the brand without the creator's knowledge.

## 5. Brand data isolation

This is the requirement called out most specifically by the client, so it gets explicit
treatment:

- A brand's `Campaign`, `CampaignParticipant`, `ContentSubmission`, and `PerformanceMetric`
  records are only ever queryable scoped to `brandId = session.brandId`. This should be enforced
  at the data-access layer (e.g. a repository function that always requires and applies the
  scoping brand id), not re-implemented ad hoc in every endpoint — one central place to get this
  right, not twenty places to risk getting it wrong.
- A brand should never receive a creator's *private* data through any screen — only the fields
  relevant to that collaboration (submitted content, performance on their campaign, maybe a
  public-profile-equivalent view of the creator). Full creator analytics, wallet info, referral
  earnings, and other brands' campaigns stay out of reach regardless of role-check success,
  because they're simply never included in any brand-facing query or response shape.
- Recommend an explicit test (manual or automated) before launch: log in as Brand A, attempt to
  access Brand B's campaign ID directly via URL/API — this must fail, not just be hidden from
  navigation.

## 6. Wallet verification

- Ownership verification should use a signed-message challenge (creator signs a one-time
  message proving control of the address) rather than trusting a pasted address at face value —
  reduces the risk of a payout being sent to an address the creator doesn't actually control.
- The exact verification flow, re-verification policy (e.g. what happens if a creator changes
  wallets), and whether multiple wallets per creator are allowed are still open
  (`INTEGRATION_FEASIBILITY.md`, `OPEN_CLIENT_QUESTIONS.md`) — but whatever is decided, the
  **never store seed phrases or private keys** constraint is absolute and should be enforced by
  never building a UI field that could accept one (i.e., don't build a generic "wallet secret"
  input at all, so there's no path to misuse even by accident).

## 7. Financial records

- `Payment` and `CommissionRecord` rows are **creator-private (read-only) + admin-only
  (read/write)**. No brand ever sees payment amounts or commission data.
- Impact Cards must be generated from an explicit allow-list of fields (per `DATA_MODEL.md`),
  implemented so that wallet addresses, payment amounts, and confidential campaign terms are
  **structurally excluded from the card-rendering code path** — not filtered out by a flag that
  could be misconfigured, but simply never fetched into the data the card-rendering function
  receives.
- Any admin action that changes a payment status or commission amount should be logged (see §9)
  given this is real money changing status, even if the actual on-chain transaction is executed
  manually by an admin outside the app initially (per the sequencing note in
  `INTEGRATION_FEASIBILITY.md`).

## 8. Admin privileges

- Admin accounts are the highest-value target in this system (full creator PII, wallet
  addresses, payment authority, brand data, campaign control) — recommend mandatory
  multi-factor authentication for all admin accounts specifically, even if not required for
  creator/brand accounts at launch.
- Admin actions that affect money (payment status changes), access (suspending a creator/brand,
  changing a commission percentage), or public content (publishing a case study, verifying a
  creator) should be deliberate, confirmed actions in the UI — not one-click, given the blast
  radius of a mistake or a compromised admin session.

## 9. Audit logs

- At minimum, log: who (admin user id) did what (action type) to which record (entity + id)
  and when, for: payment status changes, commission config changes, creator/brand
  suspension/verification changes, campaign creation/status changes, and case-study
  publishing.
- Audit logs are **admin-only**, and ideally append-only (not editable even by admins) so they
  remain trustworthy if something needs to be investigated later.

## 10. Public Impact Cards

- Treated as public, unauthenticated content once published — anyone with the link can view it,
  indefinitely, unless revoked. The creator should be able to revoke/unpublish their own card.
- Because it's public, the allow-list discipline in §7 is the main safeguard — design the
  feature assuming the link **will** circulate, not assuming limited visibility.

## Summary: the one rule that matters most

Every piece of private data in this system (a creator's analytics/wallet/earnings, a brand's
campaign/creator roster) must be reachable through exactly one server-side-enforced path keyed
to the authenticated user's own id — never through a client-suppliable id that merely "happens"
to usually match. Get that one rule right at the data-access layer and most of the
brand-isolation and creator-privacy requirements above follow from it automatically; get it
wrong and no amount of frontend hiding will prevent a leak.
