# Implementation Roadmap

Status: proposed sequencing for review — not started. Phases are ordered by dependency, not
by calendar time; some work within and across phases can run in parallel (noted explicitly).

## Phase 0 — Foundations (nothing role-gated can start before this)

| Track | Work |
|---|---|
| **Business decisions** (blocking, needed first) | Choose backend stack/hosting and database; decide X API budget approach (pending the feasibility spike); get a legal/compliance read on international crypto payouts; decide the brand-onboarding trigger (see `OPEN_CLIENT_QUESTIONS.md`). None of these are engineering tasks — they're client/business calls that unblock engineering. |
| **Backend** | Stand up the actual API service + database + session/auth mechanism. This is the single biggest unlock in the whole roadmap — today's app has none of this (`PROJECT_AUDIT.md`). |
| **Database** | Implement the minimum schema slice needed for login to work: `User`, `CreatorProfile`, `Brand` (full model in `DATA_MODEL.md`, built incrementally, not all at once). |
| **Frontend (can start immediately, in parallel)** | Build `AuthProvider`, `AppLayout`, route guards, and empty portal shell pages against **mock data**, using the exact same mock-service convention the existing app already uses (`services/*.service.ts` wrapping fake data with simulated latency) — this means UI work is not blocked waiting for the backend to be finished, only for the backend's eventual real contract to match. |

## Phase 1 — Real accounts & portal shells

| Track | Work |
|---|---|
| Backend | Login/session endpoints, role resolution, `CreatorProfile` + `Brand` CRUD (brand creation is admin-only, per confirmed requirement). |
| Frontend | `/login`, `/join` (creator registration — can launch with manual registration first and layer in X OAuth once Phase 3's spike confirms feasibility, rather than blocking registration entirely on X), creator portal overview + profile, brand portal overview, admin portal overview. |
| Reused as-is from the existing app | `EntityAvatar`, `CreatorRow`, `Card`/`Badge`/`Tabs`/`Dialog` primitives, the whole theme system, `Container`/`SectionHeading` — all directly usable inside the new portals without modification. |
| Testing (start here, not later) | Auth flow correctness and — critically — role/ownership isolation tests (can Brand A ever reach Brand B's data). This is the highest-consequence area in the whole project to leave untested. |

## Phase 2 — Campaigns, participation, content & approvals

This is the operational core connecting all three portals.

| Track | Work |
|---|---|
| Backend/DB | `Campaign`, `CampaignParticipant`, `ContentSubmission`, `PostApproval`, `PerformanceMetric` (schemas in `DATA_MODEL.md`). |
| Frontend | Admin: campaign creation + creator assignment. Creator: browse/apply to open campaigns (reuses today's `ProjectCard`/filter UI patterns almost directly), submission + progress tracker. Brand: campaign monitor (reuses `PerformanceAreaChart`/`CreatorPerformanceTable` shapes) + a **real** content review/approve-reject screen (today's `ApprovalHistory` is read-only display — this phase gives it a real write path). |
| Can run in parallel | Admin's campaign-creation tooling and the creator-facing browse/apply UI can be built independently once the `Campaign` schema is fixed, by different people. |
| Migration decision (end of phase, not disruptive) | Point the public `/projects` marketplace at real campaigns with `status = open`, per the design note in `SYSTEM_ARCHITECTURE.md` — this can happen without changing how the public page looks or behaves. |

## Phase 3 — Social integrations

| Track | Work |
|---|---|
| Prerequisite | The live technical spike recommended in `INTEGRATION_FEASIBILITY.md` (especially X's current tier/pricing) and the resulting budget decision. |
| Backend | OAuth token exchange + encrypted storage (`SocialAccountAuthorization`), scheduled sync jobs for `AnalyticsSnapshot` where an API genuinely supports it, a manual-entry fallback path where it doesn't (e.g. Binance Square, pending its own research; possibly CoinMarketCap pending the scope clarification). |
| Frontend | Connect-account UI in the creator profile, per-platform connection status, analytics display that visibly distinguishes verified/API-sourced numbers from estimated/manual ones (per the no-fabrication constraint). |
| Parallelizable | Can run alongside Phase 2 once Phase 1's auth exists — this track is mostly scoped to `CreatorProfile`/`SocialAccount` and doesn't depend on the campaign system. |

## Phase 4 — Scores, referrals, wallets, payments

| Track | Work |
|---|---|
| Prerequisite | Client-supplied Builder/Smart Followers/Soara Score formulas (ship the score UI as "coming soon" rather than placeholder numbers if these aren't ready yet — consistent with the no-fabrication rule). Legal/compliance sign-off on crypto payouts before real money moves (can build the UI/tracking earlier; just don't execute real payments before this). |
| Backend/DB | `CommissionConfig` + `CommissionRecord` + referral entities; wallet connect + signed-message verification; `Payment` tracking, admin-executed manually at first (per the sequencing recommendation in `INTEGRATION_FEASIBILITY.md` — a fully automated treasury system is a larger, separate security investment, not a Phase 4 default). |
| Frontend | Creator referral dashboard, wallet connect screen, earnings/payment history, admin payout review screen. |

## Phase 5 — Public-facing additions

| Track | Work |
|---|---|
| Dependency | `CampaignCaseStudy` must be built from **approved** `PerformanceMetric` data (confirmed constraint) — so real publishable content naturally depends on Phase 2 having produced real completed campaigns first. Frontend scaffolding (with mock data, same convention as today) can start earlier. |
| Frontend | `/success-stories` public portfolio page with charts (including the client-requested pie charts), Impact Card generator + public share view (allow-listed fields only, per `SECURITY_AND_PRIVACY.md`), support contact wiring once the client supplies real Telegram/email details. |

## Phase 6 — Hardening & launch

- Security review specifically targeting brand-isolation and creator-privacy boundaries
  (`SECURITY_AND_PRIVACY.md`) — adversarial-style manual testing (log in as Brand A, try to
  reach Brand B's records via direct API/URL manipulation, not just the UI).
- Audit log verification for all money/access/content-publishing admin actions.
- Full regression pass of the original public site to confirm nothing in the existing,
  already-working experience broke during the expansion.

## Cross-cutting: testing

No automated test suite exists today. Recommend introducing integration-level tests starting
in Phase 1 for auth/role-isolation specifically (the highest-consequence area to regress
silently), with a manual QA checklist per portal before each phase ships, rather than
deferring all testing to Phase 6.

## What's retained vs. what needs modification

**Retained as-is:** homepage and all its sections, `/creators` (public directory), 
`/start-campaign` (brand/creator enquiry form), pricing/FAQ sections, the entire theme and
design system, all `components/ui/` primitives.

**Needs a decision, then modification:** `/projects` (migrates to real-campaign-backed data at
the end of Phase 2, no visual change required), `/tracking` (decide public-demo-page vs.
retire, per `SYSTEM_ARCHITECTURE.md` §5 — not urgent, doesn't block anything else),
`/creators/:slug` (keep as the public directory entry; make sure its relationship to the new
private creator dashboard is clear in both copy and routing so the two are never confused),
the mock `CampaignOverview`/`ApprovalHistory` types (evolve into real schema-backed versions
per `DATA_MODEL.md` — the existing component shapes were deliberately built close to what the
real thing needs, so this is largely a data-source swap, not a UI rebuild).
