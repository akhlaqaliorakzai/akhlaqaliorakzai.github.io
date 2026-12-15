# Admin Account & Access Management (Phase 6)

Status: **implemented and tested**, not a proposal. Closes three concrete gaps that an audit of
the existing codebase found — each one a feature that was clearly *started* in an earlier phase
(a schema enum value, a security check, a write-only log) but never finished with the other half
of its own implementation. Nothing in this phase invents a new business rule, platform
integration, or financial calculation — see `docs/OPEN_CLIENT_QUESTIONS.md` #27-29 for what was
deliberately deferred instead of guessed at.

## 1. Why these three, specifically

A full repo audit (git history, `CLAUDE.md`, every `docs/` file, every Prisma model/enum, every
route) before writing any code found three genuinely half-built features, as opposed to
intentionally-deferred ones (score formulas, commission math, Instagram/X integrations — all
already correctly left alone):

- `InvitationStatus.REVOKED` and `AuditAction.BRAND_INVITATION_REVOKED` have existed in
  `schema.prisma` since Phase 1/2, but no service function or route ever set or used either value.
- `User.isActive` has been fully enforced on every single request since Phase 1
  (`require-auth.ts` re-checks it fresh from the database and immediately invalidates the session
  if false) — but no route anywhere ever set it to `false`. The lock existed; there was no key.
- `AuditLog` rows have been written from 12+ call sites across every phase — but no route ever
  read one back. A complete audit trail was being recorded for nobody to see.

Each of these is "finish what Phase 1/2 started," not "build something new."

## 2. Brand invitation lifecycle

### Revocation

`POST /api/admin/brand-invitations/:id/revoke` — admin-only. Only a still-`PENDING` invitation can
be revoked (409 otherwise, with the invitation's actual current status in the message); 404 for a
nonexistent id. Sets `status: REVOKED`, audit-logs `BRAND_INVITATION_REVOKED` (the enum value that
already existed, unused, since Phase 2). A revoked invitation's token is rejected the same way an
expired one already was (`findValidInvitationByToken`'s existing check).

The response is explicitly field-allowlisted (`select`, not a raw Prisma object) — a review of the
first draft of this endpoint during manual testing found it was returning the invitation's
`tokenHash` field by accident (the raw `update()` result includes every column unless you say
otherwise). This is the same category of mistake as the Phase 5 `countryRegion` leak: caught by
testing before commit, fixed, and now has a dedicated regression test
(`tests/invitations.test.ts`'s "never returns the token hash in the revoke response either") that
was verified to actually fail without the fix before being accepted as a real guard.

### Computed expiry

`GET /api/admin/brand-invitations` now returns an `expired: boolean` per invitation — `true` only
when `status === "PENDING"` and `expiresAt` has passed. This is computed on every read, never
written to the database — mirroring the acceptance flow's own expiry check
(`findValidInvitationByToken`) instead of adding a second write path that could drift out of sync
with it. An `ACCEPTED` invitation is never reported as expired even if its original deadline has
long passed, since expiry only matters for invitations still waiting to be used.

### Frontend

`src/pages/admin/admin-brands-page.tsx` — previously a placeholder whose own copy said it was
waiting on "brand onboarding," which had actually existed on the backend since Phase 1. Now shows
the brand account list (with activate/deactivate, see §3) and the invitation list (status badges,
revoke action) side by side, plus `CreateInvitationDialog`
(`src/features/admin/components/create-invitation-dialog.tsx`) — a two-step dialog: fill the form,
then copy the one-time acceptance link (there is still no email service in scope, so delivering
the link to the brand representative is still a manual admin step, unchanged from how this already
worked via curl/Postman before this phase).

## 3. Account activation

`POST /api/admin/creators/:id/status` and `POST /api/admin/brands/:id/status`, body `{ isActive }`.
Both resolve the given profile id to its underlying `User.id` and toggle `isActive` there — 404 if
the profile doesn't exist, idempotent if already in the requested state. Every call is audit-logged
as `USER_DEACTIVATED` or `USER_REACTIVATED` (two new `AuditAction` enum values — the only schema
change this phase needed).

**Enforcement already existed; this is only the trigger.** `require-auth.ts` has checked
`User.isActive` fresh from the database on every authenticated request since Phase 1, and
immediately clears the session if false. That means deactivating a creator or brand takes effect
on their *very next request* — no explicit session-destroy step was needed, and this was verified
with a real end-to-end test: register a creator, deactivate them mid-session, confirm their
existing session is rejected on the next call, confirm a fresh login attempt is also rejected,
then reactivate and confirm login works again.

**Deliberately narrow scope**: deactivation only blocks login/API access. It does not cancel,
hide, or modify any of the account's existing campaigns, submissions, payments, wallets, or
referrals — verified directly (a wallet added before deactivation is still there after). There is
also no route to deactivate an `ADMIN` — both endpoints resolve the target id as a
`CreatorProfile`/`BrandProfile` id, and an admin user has neither, so posting an admin's own user
id to either route 404s. This isn't a documented policy decision bolted on top; it's a structural
consequence of how the two routes are scoped, verified by its own test.

### Frontend

A shared `AccountStatusToggle` component (`src/components/shared/account-status-toggle.tsx`,
reused by both the creator detail page and the new brands page) renders a Deactivate/Reactivate
button behind a `ConfirmDialog` that explains exactly what will and won't happen before the admin
confirms.

## 4. Audit log viewer

`GET /api/admin/audit-log` — paginated (max 100/page), filterable by `action`, includes the
actor's `{ id, email, role }` via the existing `AuditActor` relation, never a password hash or
other credential. This is the first and only route that ever reads an `AuditLog` row; no new write
path was introduced, so there's no new way for this data to become wrong. `src/pages/admin/admin-audit-log-page.tsx`
is a new admin page (new nav item "Audit log", new route `/app/admin/audit-log`) with an action
filter and pagination; each entry shows the human-readable action, actor, target, and a raw
metadata preview — shown as-is rather than custom-formatted per action, since this is an internal
debugging/accountability tool, not a user-facing feature, and guessing at a friendlier
per-action rendering for 33 different action types was out of scope for this pass.

## 5. Database changes

One migration: `20261218000000_add_account_status_audit_actions` — adds `USER_DEACTIVATED` and
`USER_REACTIVATED` to the `AuditAction` enum. No tables, columns, or existing data touched.
`InvitationStatus.REVOKED` required no migration — it was already in the schema, unused, since
Phase 1/2.

## 6. Security & privacy review

- Both activation endpoints and the revoke endpoint sit behind the existing
  `requireAuth, requireRole("ADMIN")` chain on `adminRouter` — nothing new was added to that chain.
- Verified live and in tests: a creator cannot deactivate another creator or themselves, a brand
  cannot deactivate itself or another brand, and no cross-role endpoint exists to reach these
  routes without being an admin.
- The revoke-response `tokenHash` leak (§2) was found and fixed before this phase's commit, with a
  regression test verified to actually fail without the fix — not just asserted to pass.
- The audit log viewer returns only `{ id, email, role }` for the actor — confirmed no
  `passwordHash` or other credential field is ever included.
- No new dependency was added. `npm audit` status is unchanged from Phase 5 (the one pre-existing,
  already-tracked `zod` advisory).

## 7. Test results

Backend: **234 tests passing** (200 carried over from Phase 5 + 34 new — invitation
revoke/expiry/tokenHash-exclusion tests added to `tests/invitations.test.ts`, plus new
`tests/account-status.test.ts` and `tests/audit-log.test.ts`), via `npm run test` against a real
local Postgres test database. Backend `eslint`, `tsc -b --noEmit`, and `npm run build` all clean.
Frontend: **17 tests passing**, unchanged (same precedent as Phases 2-5: no new RTL component
tests for this phase's screens, see `CLAUDE.md`'s "Known limitations"). Frontend `tsc -b`,
`vite build`, and `eslint` all clean; nav-item-count assertions in `app-navigation.test.ts` updated
for the one new "Audit log" nav item (10 → 11 admin routes).

## 8. Skipped / deferred, with reasons

- **Self-serve password reset** — needs an email-delivery policy decision not recorded anywhere;
  see `docs/OPEN_CLIENT_QUESTIONS.md` #27.
- **Notifications (email or in-app)** — new infrastructure roughly the size of this entire phase;
  see #28.
- **Cascading effects of deactivation** (e.g. auto-removing a deactivated creator from active
  campaigns) — a plausible but unconfirmed business-rule decision; see #29. The safer default
  (login-block only) was implemented instead.
- **New frontend RTL tests** for this phase's screens — deferred on the same basis as every prior
  phase's UI.
