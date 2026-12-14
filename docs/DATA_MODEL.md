# Data Model — Proposed Entities & Relationships

Status: proposal for review. No database exists today (see `PROJECT_AUDIT.md`); this is the
target shape for one, not a migration of existing code.

Visibility legend used throughout: **Public** (anyone, no auth) · **Creator-private** (the
owning creator + admin) · **Brand-private** (the owning brand + admin) · **Admin-only**
(internal team only, never exposed to any portal UI).

## Design note: `Project` (today) vs. `Campaign` (proposed)

The existing `Project` type (`src/types/project.ts`) is exactly what a `Campaign`'s **public
read-model** should look like once campaigns are admin-created and opened for applications —
name, category, reward pool, requirements, deadline, etc. Rather than building a second,
divergent "campaign" concept alongside it, the recommendation is: `Campaign` becomes the
real, admin-owned, brand-linked source of truth, and the public `/projects` marketplace
becomes a filtered view of campaigns whose status is "open for applications." This avoids
maintaining two parallel definitions of the same thing. The same logic applies to
`CampaignOverview`/`CampaignCreatorPerformance` (today's tracking mock types) — they map
directly onto `PerformanceMetric` + `CampaignParticipant` below.

## Entities

### User
Authentication identity. One per person (creator, brand contact, or admin).
| Field | Notes |
|---|---|
| id | |
| email | |
| authProviderId | nullable — set if login is via X OAuth or another provider |
| role | `creator` \| `brand` \| `admin` |
| status | active, suspended |
| createdAt | |

Visibility: **Admin-only** in full; a user can read their own row.

### CreatorProfile  *(1:1 with User where role=creator)*
| Field | Notes |
|---|---|
| id, userId (FK) | |
| displayName, bio, avatarUrl | |
| countryRegion | confirmed required field |
| verificationStatus | unverified / pending / verified |
| createdAt | |

Visibility: `displayName`, `avatarUrl`, chosen `bio` → **Public** (today's `/creators/:slug`
directory). `countryRegion`, verification evidence, internal notes → **Creator-private** /
**Admin-only**.

### SocialAccount
One row per platform a creator has connected.
| Field | Notes |
|---|---|
| id, creatorId (FK) | |
| platform | `X` \| `CoinMarketCap` \| `BinanceSquare` \| `Instagram` \| `YouTube` |
| handle, platformUserId | |
| isMandatory | true only for the X row |
| connectedAt | |

Visibility: `handle` → **Public** if the creator opts to show it. `platformUserId` →
**Creator-private/Admin-only**.

### SocialAccountAuthorization  *(kept separate from SocialAccount — per the client's explicit
point that "account authorization and analytics access are separate concerns")*
| Field | Notes |
|---|---|
| id, socialAccountId (FK) | |
| authType | oauth \| manual-verification (fallback where a platform has no usable API — see `INTEGRATION_FEASIBILITY.md`) |
| tokenRef | pointer into a secrets store — **never the raw token itself in this table** |
| scope, expiresAt | |
| status | active \| expired \| revoked \| not-applicable |
| lastVerifiedAt | |

Visibility: **Admin-only / system-only**. No portal ever renders a token or scope directly —
only a derived status like "Connected" / "Needs reconnect."

### AnalyticsSnapshot
A point-in-time measurement pulled (or manually recorded) for one social account.
| Field | Notes |
|---|---|
| id, socialAccountId (FK) | |
| capturedAt | |
| metricType | impressions \| likes \| comments \| followers \| ... |
| value | |
| sourceMethod | `api` \| `manual` \| `unavailable` |
| isEstimated | boolean — **must gate any "verified" label in the UI** |

Visibility: **Creator-private** (own) / **Admin-only** (all). Never surfaced as fact if
`isEstimated = true` or `sourceMethod = unavailable` — ties directly to the client's "do not
fabricate or label as verified" constraint.

### CreatorScore
| Field | Notes |
|---|---|
| id, creatorId (FK) | |
| scoreType | `builderScore` \| `smartFollowers` \| `soaraScore` |
| value | **left undefined until the client provides the formula** — see `OPEN_CLIENT_QUESTIONS.md` |
| formulaVersion | so historical scores remain interpretable once a formula is defined/changed |
| calculatedAt | |

Visibility: creator sees own; public sees only what's explicitly exposed via profile/Impact
Card; **Admin-only** for full history and recalculation.

### Brand
| Field | Notes |
|---|---|
| id | |
| companyName, contactName, contactEmail, websiteUrl | |
| status | prospect \| active \| inactive |
| onboardedAt | |

Visibility: **Brand-private** (own) / **Admin-only** (all). Never listed publicly as a
directory; may appear as an attributed name on a published `CampaignCaseStudy` if the brand
agrees to that.

### Campaign
| Field | Notes |
|---|---|
| id, brandId (FK) | |
| name, objective, requirements, eligibility | maps to today's `Project` fields |
| budget, rewardStructure | |
| status | draft \| open \| in-progress \| completed \| cancelled |
| createdByAdminId | campaigns are admin-created, per confirmed requirement |
| startDate, endDate | |

Visibility: **Brand-private** (the owning brand) / **Admin-only** (all). **Public** only as a
filtered, field-limited projection while `status = open` (today's `/projects` marketplace),
and again as a `CampaignCaseStudy` once completed and published.

### CampaignParticipant  *(creator ↔ campaign)*
| Field | Notes |
|---|---|
| id, campaignId (FK), creatorId (FK) | |
| status | applied \| approved \| active \| completed \| rejected |
| appliedAt, approvedAt | |

Visibility: **Creator-private** (own rows) / **Brand-private** (rows under their campaign) /
**Admin-only** (all).

### ContentSubmission
| Field | Notes |
|---|---|
| id, campaignParticipantId (FK) | |
| contentUrl, platform | |
| submittedAt | |
| status | pending \| approved \| revision-requested \| rejected |

Visibility: **Creator-private** (own) / **Brand-private** (their campaign) / **Admin-only**.

### PostApproval  *(append-only action log — matches the shape already built as
`ApprovalHistoryEntry` in `src/types/campaign.ts`, just given a real owner/actor and persistence)*
| Field | Notes |
|---|---|
| id, contentSubmissionId (FK) | |
| actor | brand user id or admin user id |
| action | approved \| revision-requested \| rejected |
| note, actedAt | |

Visibility: **Brand-private** (their campaigns) / **Admin-only** (all).

### PerformanceMetric  *(post/campaign-level — distinct from the account-level
`AnalyticsSnapshot` above)*
| Field | Notes |
|---|---|
| id | |
| contentSubmissionId (FK, nullable) or campaignId (FK) | |
| metricType | impressions \| clicks \| walletActions \| likes \| comments |
| value, measuredAt | |
| sourceMethod, isEstimated | same honesty gate as `AnalyticsSnapshot` |

Visibility: **Creator-private** (their content) / **Brand-private** (their campaign) /
**Admin-only** (all). **Public** only in aggregate, after being rolled into a published
`CampaignCaseStudy`.

### CreatorReferral
| Field | Notes |
|---|---|
| id, referrerCreatorId (FK), referredCreatorId (FK) | |
| status | pending \| active |
| createdAt | |

Visibility: **Creator-private** (both parties see their own side) / **Admin-only** (all).

### ProjectReferral  *(creator refers a brand/project)*
| Field | Notes |
|---|---|
| id, referrerCreatorId (FK), referredBrandId (FK) | |
| status, createdAt | |

Visibility: **Creator-private** (referrer) / **Admin-only**.

### CommissionConfig  *(so percentages are configurable, per confirmed requirement — never
hardcoded)*
| Field | Notes |
|---|---|
| id | |
| type | `creator-referral` \| `project-referral` |
| percentage | e.g. 5, 10 — editable by admin |
| effectiveFrom, setByAdminId | keeps a history when the client revises a rate |

Visibility: **Admin-only** to edit; the *current* percentage can be shown to creators as
informational copy ("refer a creator, earn 5%") without exposing the config table itself.

### CommissionRecord
| Field | Notes |
|---|---|
| id | |
| type | creator-referral \| project-referral |
| sourceReferralId (FK) | → CreatorReferral or ProjectReferral |
| triggerEvent | the `CampaignParticipant`/`Payment` that earned the commission |
| percentageApplied, amount, currency | `percentageApplied` is a snapshot of `CommissionConfig` at the time, so later rate changes don't rewrite history |
| status | pending \| paid |
| createdAt | |

Visibility: **Creator-private** (own, as referrer) / **Admin-only** (all).

### Wallet
| Field | Notes |
|---|---|
| id, creatorId (FK) | |
| address, network | network = BEP20 for now |
| label, isPrimary | |
| verificationStatus | see `SECURITY_AND_PRIVACY.md` — method not yet decided |
| connectedAt | |

**Never stores seed phrases or private keys — hard constraint, not a configuration option.**

Visibility: **Creator-private** (own) / **Admin-only** (needed for payout execution, per
confirmed requirement).

### Payment
| Field | Notes |
|---|---|
| id, creatorId (FK), walletId (FK) | |
| campaignParticipantId (FK, nullable) | null for referral-only payouts |
| amount, currency, network | |
| status | pending \| processing \| paid \| failed |
| txReference | nullable — populated once a transaction exists |
| initiatedByAdminId | payments are admin-executed, per confirmed requirement |
| createdAt, paidAt | |

Visibility: **Creator-private**, read-only (own) / **Admin-only**, read/write (all).

### ImpactCard
| Field | Notes |
|---|---|
| id, creatorId (FK) | |
| shareToken/slug | public link |
| includedFields | explicit allow-list of what's shown (scores, achievements, socials, etc.) |
| isPublic | |
| generatedAt | |

Visibility: **Public** via the share link, but strictly limited to `includedFields` — the
schema itself should make it structurally impossible to include wallet/financial/confidential
campaign fields (e.g. by allow-listing renderable fields in code, not by trusting a flag).
**Creator-private** for the management/edit view.

### CampaignCaseStudy
| Field | Notes |
|---|---|
| id, campaignId (FK) | |
| summary, budgetDisplayed (bool) | brand may not want the exact budget public |
| postsCount, impactfulPostsCount, totalImpressions, totalLikes, totalComments | |
| chartData | structured data for the client-requested charts (incl. pie charts) |
| status | draft \| published |
| publishedByAdminId, publishedAt | |

Visibility: **Public** once published — and only then, built strictly from approved
`PerformanceMetric` rows (confirmed constraint: "based on actual approved data").

### SupportRequest
| Field | Notes |
|---|---|
| id | |
| requesterType | creator \| brand \| guest |
| requesterId | nullable for guest/public contact |
| channel | telegram \| email \| form |
| subject, message, status | open \| in-progress \| resolved |
| createdAt | |

Visibility: **Creator-private/Brand-private** (own) / **Admin-only** (all).

## Relationship summary

```
User 1───1 CreatorProfile          (role = creator)
User 1───1 Brand                   (role = brand)
CreatorProfile 1───* SocialAccount 1───1 SocialAccountAuthorization
SocialAccount 1───* AnalyticsSnapshot
CreatorProfile 1───* CreatorScore
Brand 1───* Campaign 1───* CampaignParticipant *───1 CreatorProfile
CampaignParticipant 1───* ContentSubmission 1───* PostApproval
ContentSubmission / Campaign 1───* PerformanceMetric
CreatorProfile 1───* CreatorReferral / ProjectReferral 1───* CommissionRecord ──(rate snapshot)── CommissionConfig
CreatorProfile 1───* Wallet
CreatorProfile 1───* Payment
CreatorProfile 1───1 ImpactCard (primary; schema allows more than one if ever needed)
Campaign 0───1 CampaignCaseStudy
User / CreatorProfile / Brand 1───* SupportRequest
```
