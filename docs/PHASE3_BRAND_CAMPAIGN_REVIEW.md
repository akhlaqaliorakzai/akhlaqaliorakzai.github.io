# Brand Campaign Creation & Admin Review (Phase 3)

## 1. What changed, in one paragraph

Before this phase, campaigns were exclusively Admin-created (`docs/PRODUCT_REQUIREMENTS.md` §C). A
Brand can now create their own campaign draft, edit it, submit it for Admin review, and withdraw a
pending submission — but a Brand can never activate a campaign, bypass review, or set
`requiresBrandApproval`. Admin retains full, unchanged control over every existing capability
(direct campaign creation, status transitions, deliverables, participants, submission review) and
gains one new capability: deciding (approve / reject / request changes) on a Brand's submitted
campaign. Approving a review and activating a campaign are two separate, independently-gated
actions — approving never flips `CampaignStatus` to `ACTIVE`.

## 2. The two-axis design

- `Campaign.status` (`CampaignStatus`: `DRAFT|ACTIVE|PAUSED|COMPLETED|ARCHIVED`) — unchanged.
  Governs real-world visibility (only `ACTIVE` campaigns appear in creator discovery). Only Admin
  ever sets it, via the pre-existing `POST /:id/status` endpoint.
- `Campaign.reviewStatus` (new, nullable `CampaignReviewStatus`:
  `DRAFT|PENDING_REVIEW|CHANGES_REQUESTED|APPROVED|REJECTED`) — governs the Brand↔Admin review
  workflow. **NULL for every campaign Admin creates directly**, before or after this phase — zero
  behavioral change to the existing admin-direct path. Only ever set on a campaign a Brand created
  themselves.

This was chosen over adding new `CampaignStatus` values or a separate `CampaignRequest` model: it's
additive and nullable (no migration risk to existing rows), and it lets deliverables/participants/
submissions hang off one real `Campaign.id` from the moment of creation rather than a separate
"request" needing its own promotion step.

State machine (`backend/src/modules/campaigns/campaign-review-lifecycle.ts`):

```
DRAFT              → (brand submits)          PENDING_REVIEW
PENDING_REVIEW      → (brand withdraws)         DRAFT
                     → (admin decides)           APPROVED | REJECTED | CHANGES_REQUESTED
CHANGES_REQUESTED   → (brand edits, resubmits)  PENDING_REVIEW
APPROVED, REJECTED  → terminal this phase
```

APPROVED/REJECTED are terminal by the same reasoning already applied to `SubmissionStatus` in Phase
2: no "reopen" flow was asked for, so none was added. A rejected campaign is not deleted — its full
record and audit trail remain; a Brand would create a new campaign to try again.

## 3. Minimum fields to submit for review

Per the brief ("at minimum evaluate campaign name, objective, description, target platforms and
deliverables"), `submitCampaignForReview` (`brand-campaign-review.service.ts`) checks:

- `title` ≥ 3 characters (already required at creation)
- `objective` ≥ 5 characters
- `description` ≥ 10 characters
- at least one `targetPlatforms` entry
- at least one `CampaignDeliverable` row

Anything short of that returns `400` with the specific missing fields named. No financial or
operational minimums (budget, dates, participant limit) were invented — the brief explicitly
warned against this, and none of those are required anywhere else in the existing campaign system
either.

Draft creation itself only requires `title` — everything else, including `description`/
`objective`, can be filled in later. This required relaxing `Campaign.description`/`objective`
from `NOT NULL` to nullable at the database level (see migration notes below); the Zod layer still
requires both non-empty for every Admin-created campaign, so Admin's contract is unchanged.

## 4. Endpoints

All brand routes resolve `brandId` from the session (`getOwnBrandProfileIdOrThrow`), never from the
request — the same ownership pattern used everywhere else in this codebase. A brand acting on
another brand's campaign gets `404`, not `403`.

| Method | Path | Who | What |
|---|---|---|---|
| POST | `/api/brands/campaigns` | Brand | Create a draft (title required, everything else optional) |
| PATCH | `/api/brands/campaigns/:id` | Brand | Edit own campaign — only while `reviewStatus` is `DRAFT` or `CHANGES_REQUESTED` |
| GET | `/api/brands/campaigns/:id` | Brand | Now also returns `reviews: CampaignReview[]` |
| POST | `/api/brands/campaigns/:id/submit` | Brand | Submit for review (enforces §3's minimums) |
| POST | `/api/brands/campaigns/:id/withdraw` | Brand | Withdraw a `PENDING_REVIEW` campaign back to `DRAFT` |
| GET/POST/PATCH | `/api/brands/campaigns/:id/deliverables`, `/api/brands/campaigns/deliverables/:deliverableId` | Brand | Manage own campaign's deliverables — same edit-lock as above |
| POST | `/api/admin/campaigns/:id/review` | Admin | `APPROVE`/`REJECT`/`REQUEST_CHANGES` on a `PENDING_REVIEW` campaign |
| GET | `/api/admin/campaigns/:id` | Admin | Now also returns `reviews: CampaignReview[]` |
| GET | `/api/admin/campaigns`, `/api/brands/campaigns` | Admin / Brand | Both list endpoints gained an optional `reviewStatus` filter query param |

`POST /api/admin/campaigns/:id/status` (activation) is completely unchanged — still the only way
any campaign goes `ACTIVE`, still Admin-only, still independent of the new review endpoint.

## 5. Privacy: review history never reaches the creator-facing route

`listCampaignReviewHistory` is called explicitly from only the admin and brand detail routes.
`getCampaignDetailOrThrow` — the function the creator-facing `GET /api/creators/campaigns/:id` also
uses — was deliberately left untouched; `reviews` is merged into the response only at the route
level on the admin/brand side. Every `CampaignReview` row is an Admin decision addressed directly
to the one Brand that owns the campaign (unlike `SubmissionReview`, there's no multi-party
Admin↔Creator private round to filter out here), so nothing further needs redacting from the Brand
side.

## 6. Database changes

New migration: `20261222000000_add_brand_campaign_review_workflow`.

- `AuditAction` gained `CAMPAIGN_SUBMITTED_FOR_REVIEW`, `CAMPAIGN_REVIEW_WITHDRAWN`,
  `CAMPAIGN_REVIEWED`.
- New enum `CampaignReviewStatus`.
- `Campaign.reviewStatus` (nullable, new column) + index.
- `Campaign.description` / `Campaign.objective` relaxed from `NOT NULL` to nullable (existing rows
  already have non-null values here — pure relaxation, not a data change).
- New table `CampaignReview` (mirrors `SubmissionReview`'s shape exactly).

Applied to both the dev and test databases by hand (same sandbox constraint as every earlier
migration in this project — see the migration file's own header comment).

## 7. Frontend

- `types/campaign-management.ts`: `Campaign.description`/`objective` now `string | null`,
  `Campaign.reviewStatus: CampaignReviewStatus | null`, new `CampaignReview` interface.
- `features/campaign-management/components/brand/`: `BrandCampaignForm` (sibling to the admin
  `CampaignForm`, not a derivative — no brand selector, no `requiresBrandApproval`, no
  create-as-active toggle; everything but `title` optional), `BrandDeliverablesPanel` (sibling to
  `AdminDeliverablesPanel`, gated by a `canEdit` prop), `BrandReviewControls` (submit/withdraw +
  review history).
- `features/campaign-management/components/admin/admin-campaign-review-panel.tsx`: approve/reject/
  request-changes UI, only rendered when `campaign.reviewStatus !== null`.
- Pages: new `brand-campaign-new-page.tsx` / `brand-campaign-edit-page.tsx`; `brand-campaigns-page.tsx`
  gained a "Create campaign" button and a review-status badge; `brand-campaign-detail-page.tsx`
  gained the review controls, an Edit button (shown only while editable), and a Deliverables tab;
  `admin-campaign-detail-page.tsx` gained the review panel; `admin-campaigns-page.tsx` gained a
  "Pending brand review" quick filter.
- Routes: `APP_ROUTES.brand.campaignNew` / `campaignEdit` added alongside the existing
  `campaigns`/`campaignDetail`.

## 8. Test results

- Backend: 22 new tests in `backend/tests/campaigns-brand-review.test.ts` (draft creation/field
  stripping, edit-lock enforcement, minimum-fields-to-submit validation, withdraw, the full
  approve/reject/request-changes state machine including the terminal-REJECTED and
  resubmit-after-CHANGES_REQUESTED paths, cross-brand isolation on every new mutating endpoint,
  and review-history visibility to Admin + the owning Brand). Full suite: **280/280 passing**
  (258 pre-existing + 22 new) — confirms no regression to Creator/Admin/existing-Brand behavior.
- Frontend: existing 20 tests unaffected (none touch campaign-management UI — see CLAUDE.md's
  "Known limitations").
- `tsc -b --noEmit` (frontend) and `tsc --noEmit` (backend): clean.
- `eslint` (both): clean (only the 3 pre-existing fast-refresh warnings).
- `vite build`: clean.
- Live verification: real HTTP requests against the running dev backend (not just the automated
  suite) walked the full journey — brand creates a title-only draft, submit is rejected with the
  exact missing-fields message, fields + a deliverable are added, submit succeeds
  (`reviewStatus: PENDING_REVIEW`), admin approves (`reviewStatus: APPROVED`, `status` still
  `DRAFT`), admin separately activates (`status: ACTIVE`), the campaign then appears in creator
  discovery, and the creator-facing detail response has no `reviews` key at all. This is
  **API-level verification via curl against a live local Postgres-backed server**, not
  browser-level — no interactive UI click-through was performed in this sandbox (see CLAUDE.md's
  "Known limitations" for why, unchanged from every earlier phase).
