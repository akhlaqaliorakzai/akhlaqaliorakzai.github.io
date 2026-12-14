# Campaign Management System (Phase 2)

Status: **implemented and tested**, not a proposal. This documents what actually exists in
`backend/src/modules/campaigns/` and `src/features/campaign-management/` after Phase 2, extending
the real auth/session foundation from Phase 1 (`docs/BACKEND_ARCHITECTURE_DECISION.md`,
`docs/LOCAL_SETUP.md`). It supersedes the `Campaign`/`CampaignParticipant`/`ContentSubmission`
*proposal* shapes in `docs/DATA_MODEL.md` — those were Phase 0 planning sketches; the schema below
is what actually shipped (richer: separate `CampaignDeliverable`, `CampaignApplication`,
`CampaignParticipant`, `Submission`/`SubmissionVersion`/`SubmissionReview`, not one flat table).

Everything here is **informational tracking**, not a payments/engagement system. No social
metrics, engagement numbers, or creator scores are computed anywhere in this module. A campaign's
`budgetAmount`/`currency` fields are descriptive only and never generate an earnings or payment
record — see "Explicit non-goals" at the end of this document.

## 1. Data model

Seven new Prisma models, all under `backend/prisma/schema.prisma`. Full relational chain:

```
BrandProfile 1───* Campaign 1───* CampaignDeliverable
Campaign 1───* CampaignApplication *───1 CreatorProfile
Campaign 1───* CampaignParticipant *───1 CreatorProfile   (created only on application ACCEPTED,
                                                            or via direct admin assignment)
CampaignParticipant 1───1 Submission  (per deliverable — @@unique([participantId, deliverableId]))
Submission 1───* SubmissionVersion     (resubmission history — one row per version)
Submission 1───* SubmissionReview      (append-only decision log: who, what, when, comments)
```

| Model | Purpose | Key constraints |
|---|---|---|
| `Campaign` | Admin-created, brand-owned campaign | `slug` unique (auto-generated, collision-retry); `brandId` FK to `BrandProfile` |
| `CampaignDeliverable` | One concrete ask within a campaign (e.g. "post a thread") | `campaignId` FK, `sortOrder` for display order |
| `CampaignApplication` | A creator's request to join a campaign | `@@unique([campaignId, creatorProfileId])` — one application row per creator per campaign, ever (even after withdrawal) |
| `CampaignParticipant` | A creator accepted into a campaign | `@@unique([campaignId, creatorProfileId])`; soft-removed via `status: REMOVED`, never deleted (preserves submission history) |
| `Submission` | The live, evolving "thread" of one participant's work on one deliverable | `@@unique([participantId, deliverableId])` — one `Submission` row per participant+deliverable; resubmission adds a `SubmissionVersion`, not a new `Submission` |
| `SubmissionVersion` | One snapshot of submitted content (postUrl, platform, caption, notes) | `versionNumber` increments per resubmission |
| `SubmissionReview` | One admin/brand decision event | Immutable once written — the audit trail for approvals/rejections/change-requests |

Enums: `CampaignStatus`, `CampaignApplicationStatus`, `ParticipantStatus`, `SubmissionStatus`,
`ReviewerRole`, `ReviewDecision` — see `schema.prisma` for exact members.

Migration: `backend/prisma/migrations/20261215000000_add_campaigns/migration.sql`, hand-authored
for the same sandbox-specific reason as the Phase 1 initial migration (see that file's header
comment and `CLAUDE.md`'s "Backend" section) — `prisma migrate dev` works normally on a real
machine; treat this file as the committed baseline, not something to regenerate.

## 2. Lifecycle rules (server-enforced, not frontend-enforced)

### Campaign status (`backend/src/modules/campaigns/campaign-lifecycle.ts`)

```
DRAFT     → ACTIVE, ARCHIVED
ACTIVE    → PAUSED, COMPLETED, ARCHIVED
PAUSED    → ACTIVE, COMPLETED, ARCHIVED
COMPLETED → ARCHIVED
ARCHIVED  → (terminal)
```

Every transition goes through `POST /api/admin/campaigns/:id/status`, which calls
`isValidCampaignTransition()` — the one and only place a status can change. The frontend's
`src/constants/campaign-transitions.ts` mirrors this map **only to decide which buttons to show**;
it is not the enforcement point, and calling the API directly with a disallowed transition still
gets rejected with a 409.

### Application status

```
PENDING   → ACCEPTED, REJECTED   (admin decision only)
PENDING   → WITHDRAWN            (creator, own application only)
ACCEPTED / REJECTED / WITHDRAWN  → terminal (no re-opening in this phase)
```

Accepting an application is transactional: it updates the `CampaignApplication` row **and**
creates the `CampaignParticipant` row in one `prisma.$transaction`, so a crash mid-way can never
leave an "ACCEPTED but not a participant" state. A campaign's `participantLimit` (if set) is
checked at **accept time**, not at apply time — see §5 for why this is a flagged open question.

### Submission status (`backend/src/modules/campaigns/submission-lifecycle.ts`)

```
SUBMITTED         → (admin decides) APPROVED | REJECTED | CHANGES_REQUESTED
                  → BRAND_REVIEW, only if campaign.requiresBrandApproval
BRAND_REVIEW      → (brand decides) APPROVED | REJECTED | CHANGES_REQUESTED
CHANGES_REQUESTED → (creator resubmits, new SubmissionVersion) → SUBMITTED
APPROVED, REJECTED → terminal (no reopening, no creator/admin/brand action)
```

**Deliberate state-model simplification** (the brief explicitly permits adapting the suggested
6-status list for a cleaner model): `SUBMITTED` is the one persisted "awaiting admin" resting
state. `ADMIN_REVIEW` stays in the Prisma enum for forward-compatibility (e.g. a future "admin
claimed this for review" step) but nothing in this phase ever sets it — admin always resolves a
`SUBMITTED` submission in one decision via `POST /submissions/:id/review`, not a separate
"claim" step.

Resubmission always re-enters the **admin** queue (back to `SUBMITTED`) even if it was the brand
who last requested changes — this matches the confirmed requirement that admin manages the final
campaign record every cycle, and keeps the brand from being bypassed accidentally on the next
round (admin decides again whether to re-forward).

**An admin or brand decision is never "content verification."** Approving a submission means "we
accept this as fulfilling the deliverable" — the system never fetches, scores, or claims to
independently verify the linked post's actual content, reach, or authenticity.

## 3. Role permissions & data isolation

Every protected route resolves identity from `req.session.userId` → `req.user` (set by
`requireAuth`), and role-scoped routers (`requireRole("ADMIN"|"CREATOR"|"BRAND")`) structurally
prevent cross-role access — a creator session can never reach an admin or brand route at all, not
even to get a 403, because those routers are mounted separately and gated before any handler runs.

- **Admin** (`/api/admin/campaigns/*`) — full CRUD, status transitions, deliverables, all
  applications/participants/submissions across every campaign and brand.
- **Creator** (`/api/creators/campaigns/*`) — every handler calls
  `getOwnCreatorProfileIdOrThrow(req.user!.id)` (`backend/src/utils/session-profile.ts`) to resolve
  *their own* `creatorProfileId` from the session — never from a client-supplied id — and uses it
  as the only scoping filter. A creator cannot see another creator's application, submission, or
  review history under any endpoint.
- **Brand** (`/api/brands/campaigns/*`) — same pattern via `getOwnBrandProfileIdOrThrow`, plus an
  explicit `assertOwnCampaign(campaignId, brandId)` helper that 404s (not 403) if the campaign
  belongs to a different brand, so probing another brand's campaign id can't be distinguished from
  a nonexistent one by response shape. A brand can only review a submission that is in
  `BRAND_REVIEW` status (i.e. explicitly forwarded by admin) for a campaign it owns — reviewing a
  merely-`SUBMITTED` (not yet forwarded) submission is rejected even for the owning brand. Brands
  never get access to the full creator directory or any creator's private/financial data — the
  only creator fields exposed to a brand are via `listParticipantsForCampaign`'s limited select
  (display name, country/region, status), the same shape used for admin's participant list.

All of this is verified by direct-HTTP negative tests, not just inferred from code reading — see
§6.

## 4. API endpoints

### Admin — `/api/admin/campaigns` (`requireAuth`, `requireRole("ADMIN")`)

| Method | Path | Purpose |
|---|---|---|
| GET | `/dashboard` | Live stats (see §7) |
| GET | `/` | List/search/filter/paginate campaigns |
| POST | `/` | Create campaign (brandId, title, description, objective, dates, requirements, platforms, budget info, `requiresBrandApproval`, initial status DRAFT/ACTIVE) |
| GET | `/:id` | Campaign detail (incl. brand name) |
| PATCH | `/:id` | Update campaign fields (never brandId/id/slug/status — see schema comment) |
| POST | `/:id/status` | Change lifecycle status (validated transition) |
| GET / POST | `/:id/deliverables` | List / create deliverables |
| PATCH | `/deliverables/:deliverableId` | Update a deliverable |
| GET | `/applications/list` | List/filter applications (by campaign, status) |
| POST | `/applications/:applicationId/decision` | Accept/reject a pending application |
| GET / POST | `/:id/participants` | List participants / directly assign a creator |
| POST | `/participants/:participantId/remove` | Soft-remove a participant (preserves history) |
| GET | `/submissions/list` | Cross-campaign submission review queue |
| POST | `/submissions/:submissionId/review` | APPROVE / REJECT / REQUEST_CHANGES / FORWARD_TO_BRAND |

### Creator — `/api/creators/campaigns` (`requireRole("CREATOR")`)

| Method | Path | Purpose |
|---|---|---|
| GET | `/dashboard` | Own stats |
| GET | `/` | Discover ACTIVE campaigns only |
| GET | `/:id` | Campaign detail — 404 for non-ACTIVE campaigns unless the creator already has an application or participation row for it (so an accepted creator can still view a campaign once it's paused/completed) |
| POST | `/:id/apply` | Apply (rejected if not ACTIVE, deadline passed, or duplicate) |
| GET | `/applications/mine` | Own applications + status |
| POST | `/applications/:applicationId/withdraw` | Withdraw own PENDING application |
| GET | `/participations/mine` | Own accepted campaigns |
| GET | `/:id/deliverables` | Own campaign's deliverables (403 if not an active participant) |
| POST | `/:id/submissions` | Submit or resubmit content for a deliverable |
| GET | `/submissions/mine` | Own submission history |
| GET | `/submissions/:submissionId` | One own submission's full detail/review history |

### Brand — `/api/brands/campaigns` (`requireRole("BRAND")`)

| Method | Path | Purpose |
|---|---|---|
| GET | `/dashboard` | Own stats (scoped to own brandId) |
| GET | `/` | Own campaigns only |
| GET | `/:id` | Own campaign detail (404 if not owned) |
| GET | `/:id/participants` | Own campaign's participants (read-only) |
| GET | `/submissions/list` | Own campaigns' submissions |
| POST | `/submissions/:submissionId/review` | APPROVE / REJECT / REQUEST_CHANGES — only submissions in `BRAND_REVIEW` for an owned campaign |

Note the deliberate Express route-ordering requirement: each router registers its single-segment
`GET /dashboard` **before** `GET /:id` — otherwise `/:id` would greedily match and try (and fail)
to treat `"dashboard"` as a campaign id. This is an Express-specific gotcha (first-match-wins);
React Router's ranking algorithm does not have the same issue on the frontend side.

## 5. Admin ↔ Brand approval workflow

Flow: **Creator submits → Admin reviews → (if the campaign's `requiresBrandApproval` is true)
Admin forwards to Brand → Brand decides → status is final (or creator resubmits on
CHANGES_REQUESTED, which always returns to the Admin queue).**

`requiresBrandApproval` is set per-campaign at creation/edit time (admin-controlled). Campaigns
with it `false` are fully admin-managed — `FORWARD_TO_BRAND` is rejected by
`resolveAdminDecision()` for such a campaign even if an admin tries to call it, because the rule
itself checks `campaignRequiresBrandApproval`.

## 6. Security/isolation verification

All of the following are covered by actual negative HTTP tests (not just code inspection), in
`backend/tests/campaigns-admin.test.ts`, `campaigns-creator.test.ts`, `campaigns-brand.test.ts`,
`campaigns-isolation.test.ts`, `campaigns-dashboards.test.ts`:

- Unauthenticated requests rejected (401) on every router.
- Cross-role requests rejected (a creator session hitting an admin or brand route; a brand session
  hitting an admin or creator route).
- A creator cannot view, withdraw, or act on another creator's application/submission.
- A brand cannot view or act on another brand's campaign/participants/submissions — 404, not 403,
  to avoid confirming existence.
- A brand cannot review a submission that hasn't been forwarded (still `SUBMITTED`), even for its
  own campaign.
- Invalid campaign status transitions rejected (e.g. `COMPLETED → ACTIVE`, `ARCHIVED → anything`).
- Duplicate applications rejected (DB unique constraint + 409, not just a UI check).
- Applying to a non-ACTIVE or deadline-passed campaign rejected.
- Resubmission blocked unless the submission is in `CHANGES_REQUESTED`.
- Submitting against a deliverable from a different campaign than the one the creator is a
  participant of is rejected.
- Dashboard numbers are verified to actually reflect DB state and not leak across tenants (e.g. a
  second brand's dashboard never reflects the first brand's campaign counts).

Additionally verified via a from-scratch real-HTTP end-to-end smoke test (not part of the
committed suite — a throwaway script run against live `npm run dev` backend/frontend, then
cleaned up) covering the full brand-invite → campaign-create → creator-apply → admin-accept →
deliverable → submit → forward-to-brand → brand-approve → dashboards-reflect-reality →
cross-brand-isolation chain end to end over real sockets, confirming the Vitest/Supertest
in-process results aren't hiding a wiring problem that only shows up over the network.

**Final test counts**: backend 85/85 passing (8 test files, including the pre-existing Phase 1
34), frontend 17/17 passing (unchanged from Phase 1 — this phase added no new frontend unit tests
beyond what the pre-existing suite covers; UI correctness was verified via build/typecheck/lint
plus the E2E smoke test, not new RTL tests). `tsc -b --noEmit`, `vite build`, and `eslint` are
clean on both the frontend and `backend/` (pre-existing, unrelated warnings only — see
`CLAUDE.md`'s "Known limitations").

## 7. Dashboards

All three (`getAdminDashboard`, `getCreatorDashboard`, `getBrandDashboard` in
`backend/src/modules/campaigns/dashboards.service.ts`) are `Promise.all([prisma.count(...), ...])`
— live counts against the real tables, computed on every request. Nothing is cached, hardcoded, or
estimated, and none of the three touches engagement/impressions/follower numbers (no such data
exists anywhere in this system).

| Role | Stats returned |
|---|---|
| Admin | totalCampaigns, activeCampaigns, draftCampaigns, completedCampaigns, pendingApplications, pendingSubmissions, submissionsAwaitingBrandReview, activeParticipants |
| Creator | availableCampaigns, pendingApplications, acceptedCampaigns, pendingReviews, approvedSubmissions, changesRequested |
| Brand | totalCampaigns, activeCampaigns, completedCampaigns, participatingCreators, submissionsAwaitingReview, approvedSubmissions, rejectedSubmissions, totalDeliverables |

## 8. Frontend

`src/features/campaign-management/` holds all shared UI (status badges, the create/edit
`CampaignForm`, and per-role panels under `components/{admin,creator,brand}/`).
`src/services/{admin,creator,brand}-campaigns.service.ts` wrap the endpoints above — pages never
call `fetch` directly. `src/types/campaign-management.ts` mirrors the backend's shapes but is
deliberately **not** re-exported from `types/index.ts`'s barrel, because its `CampaignStatus`
would collide by name (not meaning) with the pre-existing mock-marketplace `CampaignStatus` in
`types/project.ts` — import it directly (`from "@/types/campaign-management"`) wherever needed.
Likewise `CampaignPlatform`/`CAMPAIGN_PLATFORM_META` are a wholly separate type/constant from the
pre-existing `Platform`/platform-icons map, because the backend's `SocialPlatform` enum
(`X`, `COINMARKETCAP`, `BINANCE_SQUARE`, `INSTAGRAM`, `YOUTUBE`) has different casing and
membership than the original marketplace's `Platform` type.

Real pages per role (replacing the Phase 1 `PortalPlaceholder` for these specific routes only —
other placeholder pages like `/app/admin/referrals` or `/app/creator/wallet` are unrelated to
campaigns and unchanged):

- **Admin**: `campaigns` (list), `campaigns/new`, `campaigns/:id` (tabs: Overview/Deliverables/
  Participants/Applications/Submissions), `campaigns/:id/edit`, `submissions` (global review
  queue), `overview` (real dashboard).
- **Creator**: `campaigns` (tabs: Discover/My Applications/My Campaigns), `campaigns/:id`
  (relationship-state-driven: apply dialog, application-status card, or deliverables+submission
  UI depending on whether/how the creator relates to the campaign), `overview` (real dashboard).
- **Brand**: `campaigns` (list), `campaigns/:id` (tabs: Overview/Creators/Submissions),
  `overview` (real dashboard).

## 9. Local setup additions

Nothing new beyond `docs/LOCAL_SETUP.md`'s existing steps — the campaign tables are part of the
same `npx dotenv -e .env -- npx prisma migrate deploy` / `migrate dev` step, since they're a
second migration in the same `backend/prisma/migrations/` folder. No new environment variables,
no new external services. Running the full test suite is unchanged (`cd backend && npm test`,
`npm test` at the repo root for the frontend) — the new `campaigns-*.test.ts` files run
automatically as part of the existing Vitest config.

## 10. Known limitations (this module specifically)

- No automated frontend unit/RTL tests were added for the new campaign screens — verified via
  build/typecheck/lint plus a manual-equivalent real-HTTP E2E smoke script, not new component
  tests. Open `npm run dev` (both apps) in a real browser to confirm interactive behavior
  (status-change confirm dialogs, form validation, pagination, resubmission UI) before sign-off.
- No admin UI exists for browsing the full creator/brand directories (`/app/admin/creators`,
  `/app/admin/brands` are still Phase 1 placeholders) — unrelated to campaigns, but worth noting
  because the admin campaign-create brand-picker and assign-participant creator-picker both
  silently depend on the existing `/api/admin/brands` / `/api/admin/creators` list endpoints
  working, which they do, independent of there being a full management UI for them yet.
- `participantLimit` is enforced at **accept time**, not at apply time (see §5 of
  `docs/OPEN_CLIENT_QUESTIONS.md` for why this is flagged rather than silently assumed).

## 11. Explicit non-goals (do not infer these exist)

- No social metrics, engagement numbers, impressions, or "verified reach" are computed, fetched,
  or displayed anywhere in this module.
- No creator score/ranking logic of any kind.
- No referral/commission calculation tied to campaigns.
- No payment or earnings record is ever created as a side effect of a submission being approved —
  `budgetAmount` is descriptive campaign information only, never a ledger entry, and there is no
  code path from "submission APPROVED" to any kind of financial record.
- No automatic verification that a linked `postUrl` is real, live, or matches the claimed
  platform/content — an approval is a human (admin/brand) judgment call recorded in
  `SubmissionReview`, not a system-verified fact.
