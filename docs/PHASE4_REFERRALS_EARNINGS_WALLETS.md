# Referrals, Earnings, Wallets & Scores (Phase 4)

Status: **implemented and tested**, not a proposal. Extends the real Phase 1-3 foundation
(auth/campaigns/social) with record-keeping for creator/brand referrals, independent wallets, and
admin-managed payment records.

**The one rule that shaped every decision in this phase**: the client's own descriptions of
referral commissions, brand-referral revenue, wallet verification, and the three named creator
scores all include language like "subject to further agreement," "still requires investigation,"
or simply no formula at all (see `docs/PRODUCT_REQUIREMENTS.md` §F-G, §B). Per the project's
standing rule, **nothing here calculates or fabricates a number that depends on one of those
unconfirmed rules.** What's built is real, working *record-keeping* — who referred whom, what
wallet a creator claims, what an admin says is owed/paid — never a calculated commission, revenue
split, or score. Every place a calculation was deliberately *not* added is called out below and
in `docs/OPEN_CLIENT_QUESTIONS.md` §19-23.

## 1. Creator referrals

### Data model

`CreatorProfile.referralCode` — a random 8-character code (`backend/src/utils/referral-code.ts`),
generated once at profile creation (both password and Google registration paths), unique,
collision-retried the same way campaign slugs are (`referrals.service.ts#generateUniqueReferralCode`,
mirroring `campaigns.service.ts#generateUniqueSlug`).

`CreatorReferral` — one row per (referrer, referred) pair:
- `referredCreatorId` is `@unique` — the actual database guarantee that a creator can be referred
  **at most once, ever**. Not just an application check.
- `status: ACTIVE | REVOKED` — `REVOKED` is an admin-only anti-fraud/data-integrity action (e.g.
  two accounts controlled by the same person), not a commission-eligibility state. There is no
  "pending" state, because there's no approval workflow to be pending on — the relationship is
  recorded the moment a code is redeemed.

### Attribution flow

A creator redeems another creator's code (`POST /api/creators/me/referrals/redeem`, request body
`{ code }`). `backend/src/modules/referrals/referrals.service.ts#redeemReferralCode` enforces, in
order:

1. The calling creator hasn't already been attributed to anyone (`referredCreatorId` unique check,
   friendly 409 before even hitting the DB constraint).
2. The code exists.
3. Not self-referral (`referrer.id !== creatorProfileId`).
4. Not a mutual-referral loop — rejected if the code's owner was *already* referred by the calling
   creator (A referring B right after B referred A is a conflicting relationship, not a literal
   duplicate, so it needed its own check).
5. A genuine concurrent double-redeem (double-click, two tabs) is caught via Prisma's `P2002` on
   the same unique constraint and turned into a clean 409 — the same fix pattern used for Phase 3's
   Google sign-in race (see `docs/SOCIAL_AUTH_AND_ANALYTICS.md`), verified with a real
   `Promise.all` race test against Postgres, not a simulated one.

`GET /api/creators/me/referrals` returns the caller's own code, who referred them (if anyone), and
everyone they've referred — never another creator's referral graph.

### Admin

`GET /api/admin/referrals` (paginated, filterable by status) and
`POST /api/admin/referrals/:id/revoke` (optional reason, audit-logged as
`CREATOR_REFERRAL_REVOKED`). Revoking is the only state-changing admin action in this subsystem.

**No commission is calculated anywhere in this flow.** See §19 in `docs/OPEN_CLIENT_QUESTIONS.md`.

## 2. Brand referral attribution

Brands don't self-register (admin-invited only — unchanged from Phase 1), so the only realistic
attribution point is the inviting admin. `createBrandInvitationSchema` gained an optional
`referredByCreatorId` (validated to exist), stored on `BrandInvitation`, and copied onto
`BrandProfile.referredByCreatorId` at acceptance (`invitations.service.ts`). Visible on
`GET /api/admin/brands` and `GET /api/admin/brand-invitations`. The brand itself never sees or
sets this field — there is no brand-facing route that touches it at all.

**No revenue or commission percentage is calculated from this relationship.** See §20.

## 3. Wallets

`Wallet` — independent/self-custody address, `network` stored as **free text, not a closed enum**
(BEP20 is the client's stated *preference*, see `docs/PRODUCT_REQUIREMENTS.md` §G — not a
confirmed restriction; hardcoding an enum would be assuming something unconfirmed). Multiple
wallets per creator allowed, one `isPrimary` at a time (setting a new one primary atomically
un-primaries the rest, in a transaction). `verificationStatus` is always `UNVERIFIED` — nothing in
this phase ever sets `VERIFIED`, because the verification method itself isn't agreed (§21).

**There is no field anywhere in this model, or anywhere in the add-wallet form, that could accept
a private key or seed phrase.** That's not a validation rule that could be bypassed — the field
simply doesn't exist, per the hard constraint in `docs/SECURITY_AND_PRIVACY.md` §6.

A wallet's `address`/`network` are immutable once added — only `label` and `isPrimary` are
editable. Fixing a typo means removing the wallet and adding a new one (two distinct, auditable
events), not silently editing where a payout would go.

Creator routes: `GET/POST /api/creators/me/wallets`, `PATCH/DELETE /api/creators/me/wallets/:id`
(all 404 on a wallet that isn't the caller's own — same response as "doesn't exist"). Admin route:
`GET /api/admin/wallets` — **read-only**; there is no admin route to create, edit, or delete a
creator's wallet, so an admin can never redirect a creator's own payout destination.

## 4. Payments & earnings

`Payment` — an admin-created, admin-managed bookkeeping record. Deliberately generic:
- `amountCents` (integer, smallest currency unit — no floating-point money anywhere in this model).
- `description` — **free text**, not a structured link to a specific campaign/commission, because
  which source a payment should be tied to depends on the commission rules that don't exist yet
  (§23).
- `status: PENDING | PROCESSING | PAID | FAILED`, transitions validated server-side by
  `payment-lifecycle.ts` (`PENDING→PROCESSING/FAILED`, `PROCESSING→PAID/FAILED`, both terminal
  states final) — same "explicit transition map" pattern as
  `campaigns/campaign-lifecycle.ts`/`submission-lifecycle.ts`.
- `txReference` — informational only, entered by an admin *after* a real transfer already
  happened somewhere else. **This app never calls a payment API and never initiates a blockchain
  transaction.**

A payment can never be created in any status other than `PENDING` — `createPaymentSchema` has no
`status` field at all, so there is no payload shape that could create an already-"paid" record.
Every status change is audit-logged (`PAYMENT_STATUS_CHANGED`, with who and when).

**Nothing in the campaign/submission-approval code path writes to this table.** An approved
submission is not a payment — that principle was already established in Phase 2
(`docs/CAMPAIGN_SYSTEM.md` §11) and Phase 4 doesn't change it.

Creator routes (read-only): `GET /api/creators/me/payments` (own history),
`GET /api/creators/me/earnings` (a live aggregate — total paid, pending/processing/failed counts
— computed the same "dashboards are live counts, nothing stored" way as Phase 2's dashboards, not
cached or estimated). Admin routes: `GET /api/admin/payments` (paginated, filterable by
creator/status), `POST /api/admin/payments` (create), `POST /api/admin/payments/:id/status`
(transition).

## 5. Creator scores (Builder Score, Smart Followers, Soara Score)

`CreatorScore` exists as a table (`creatorProfileId`, `scoreType`, nullable `value`, nullable
`formulaVersion`/`calculatedAt`) so historical scores stay interpretable once a real formula is
ever defined. **Nothing writes to this table, and no endpoint or screen reads from it.** This was
a deliberate scope decision: the brief explicitly permits skipping the calculation *and* the
display ("coming soon" screens for zero real data risked looking more finished than they are —
see `docs/OPEN_CLIENT_QUESTIONS.md` §1's own resolution, which this phase follows rather than
re-litigates). Revisit once `docs/OPEN_CLIENT_QUESTIONS.md` §22 is answered.

## 6. Frontend

New feature folder `src/features/finance/` (status badges, `ReferralCodeCard`,
`RedeemReferralForm`, `AddWalletDialog`, `WalletCard`, `CreatePaymentDialog`,
`AdminReferralsPanel`, `AdminPaymentsPanel`, `AdminWalletsList`) plus
`src/services/{creator,admin}-finance.service.ts` and `src/types/finance.ts` (mirrors the backend
shapes, deliberately excluded from `types/index.ts`'s barrel — same convention as
`campaign-management.ts`/`social.ts`).

Replaces four Phase 1 placeholders with real screens: creator `referrals`, `wallet`, `earnings`;
admin `payouts` (tabbed: payment records + read-only wallet reference) and `referrals`. No router
or navigation changes were needed — these routes already existed as role-guarded placeholders.

## 7. Security & authorization

- Every creator-facing route in this phase resolves identity from the session (`req.user.id` →
  owned `creatorProfileId`) exactly like every other creator route since Phase 1 — no client-
  suppliable id anywhere lets one creator reach another's referral, wallet, or payment data.
  Verified by tests: cross-creator wallet access returns 404 (same as "doesn't exist"), cross-
  creator payment/referral lists come back empty, never another creator's rows.
- Brands have **zero routes** touching referrals, wallets, or payments — the whole subsystem lives
  under `creatorsRouter`/admin routers, both of which structurally reject a `BRAND` session (403)
  before any handler runs.
- Admin-only routes (`/api/admin/referrals`, `/api/admin/wallets`, `/api/admin/payments`) are all
  `requireAuth + requireRole("ADMIN")`; verified 403 for Creator and Brand sessions.
- Every financial-record mutation (payment creation, status change, referral revocation, wallet
  add/update/remove) writes an `AuditLog` entry with actor, action, target, and relevant metadata
  — extending the same append-only audit trail from Phase 1-3, per
  `docs/SECURITY_AND_PRIVACY.md` §9.
- No seed phrase or private key field exists anywhere in the wallet model or form.
- No payment API, blockchain call, or external financial service is integrated anywhere — grepped
  and confirmed zero such code paths exist.

## 8. Testing

New backend test files: `backend/tests/referrals.test.ts`,
`backend/tests/wallets.test.ts`, `backend/tests/payments.test.ts`, plus a new describe block in
`backend/tests/invitations.test.ts` for brand-referral attribution. Covers: referral code
uniqueness, redemption (self-referral, mutual-loop, duplicate-attribution, and a **genuine**
concurrent-race test using `Promise.all` against Postgres's real unique constraint, not a
simulated one), admin list/revoke/role-gating, wallet CRUD + ownership isolation + primary-wallet
exclusivity + duplicate-address rejection, admin wallet read-only access (and confirmation that no
admin write route exists at all), payment creation + status-lifecycle validation (valid and
invalid transitions, terminal-state immutability) + creator read-only history/earnings +
cross-creator/cross-role isolation, and brand-referral attribution end-to-end through invitation
acceptance. Full backend suite: **169 passed** (126 before this phase + 43 new). Frontend: **17
passed**, unchanged (no new nav items were added — the referrals/wallet/earnings/payouts routes
already existed as placeholders, so no nav-count assertions needed updating this time).

## 9. Known limitations

- No automated frontend component tests were added for the new screens — same verification
  approach as Phase 2/3 (clean `tsc -b`, `vite build`, `eslint`, plus the backend's real-HTTP-level
  coverage of every endpoint these screens call).
- The admin brand-invitation creation flow still has no dedicated UI (pre-existing Phase 1
  limitation, unchanged) — `referredByCreatorId` is set the same way the rest of invitation
  creation is today: directly via the API.
- `CreatorScore` has no endpoint or UI at all yet — intentionally, see §5.

## 10. Decisions that still need client confirmation

See `docs/OPEN_CLIENT_QUESTIONS.md` §19-23 for the full list: creator-referral commission
eligibility/percentage, brand-referral revenue definition and the 10% rate, wallet ownership
verification method, the three creator score formulas, and whether a payment record should ever
carry a structured link to a specific campaign/commission once rules exist.
