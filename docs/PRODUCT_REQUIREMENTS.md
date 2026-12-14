# Product Requirements — Confirmed Client Scope

This document consolidates everything the client has confirmed so far into one canonical
reference, organized by area, with each item marked:

- **Confirmed** — stated directly by the client, safe to design/build against.
- **Confirmed intent, undefined mechanics** — the client wants this, but the exact rule,
  formula, percentage, or process has not been given. These must **not** be invented
  (see `OPEN_CLIENT_QUESTIONS.md`).
- **Constraint** — something the client explicitly ruled out or restricted.

It does not introduce anything new — it is a structured restatement of section 2 of the
brief, cross-referenced to where each item is designed in the other reports.

## A. Public Website

**Confirmed:**
- Introduces Creator League, explains services, attracts creators and brands.
- Homepage/platform introduction, creator registration entry point, brand enquiry entry
  point, How It Works, campaign success stories/portfolio, campaign performance summaries,
  pricing/business info where appropriate, FAQs, contact information.

**Constraint:** Brands must not be able to browse the entire private creator database.
The public site shows a curated/aggregate view, not the full roster with private details
(see `SECURITY_AND_PRIVACY.md` §Brand data isolation).

## B. Creator Portal

**Confirmed:**
- X account is mandatory for every creator.
- X is the intended authentication/authorization method, **subject to technical feasibility**
  (see `INTEGRATION_FEASIBILITY.md` — this is explicitly not yet guaranteed).
- CoinMarketCap, Binance Square, Instagram, YouTube are optional; creators without them can
  still register.
- Creators provide country/region.
- Creators can: view their profile + connected accounts, view their own performance/analytics,
  browse campaigns/opportunities, participate in campaigns, track submissions/progress, view
  earnings/payment records, view referrals/commissions, connect an independent wallet to
  receive payments, generate a shareable verified Impact Card.

**Confirmed intent, undefined mechanics:**
- **Builder Score**, **Smart Followers**, **Soara Score** — the client has named these three
  scores. No definition, formula, inputs, or calculation method has been provided for any of
  them. They are treated in `DATA_MODEL.md` as named-but-opaque fields to be populated once
  defined, and are explicitly flagged in `OPEN_CLIENT_QUESTIONS.md`. Nothing is designed around
  a guessed formula.

## C. Brand Portal

**Confirmed:**
- Brands get a private profile after collaboration/onboarding (not self-serve signup).
- Brands can: monitor their own campaigns, view creators assigned to their campaigns, view
  relevant creator details, view creator posts tied to their projects, monitor individual and
  collective campaign performance, review creator content, approve/reject creator posts,
  monitor results and deliverables.
- **Creator League (the internal team) creates and operates campaigns** — brands primarily
  monitor and participate in the agreed approval step, they do not self-serve campaign
  creation.

**Constraint:** Brands must not access other brands' campaigns or the full creator database.

## D. Admin Portal

**Confirmed capabilities (eventual, not necessarily all in the first milestone):**
Manage creators/registrations; review creator profiles/social accounts; monitor creator
analytics/performance; manage brands and their access; create/manage campaigns; assign
creators to campaigns; review submissions; manage approvals/deliverables; review scores and
rankings; manage referrals/commission records; view creator wallet addresses and payment info;
manage payouts/payment history; monitor campaign performance; manage success stories/public
portfolio content; handle support and verification. Admin needs a comprehensive record of each
creator and their activity.

## E. Social Platform Integrations

**Confirmed priority order:** X (mandatory, most important) → CoinMarketCap, Binance Square,
Instagram, YouTube (all optional).

**Confirmed intent:** authentic performance data, especially X impressions/likes/comments;
evaluate comment *quality*; calculate engagement rates.

**Confirmed constraints (stated by the client, not our caveat):**
- A profile URL alone does not provide private analytics.
- Authorization and analytics access are separate concerns — connecting an account is not the
  same as being able to read its private metrics.
- Different platforms have different API permissions/limitations.
- Real-time analytics may not be possible or economical.
- Actual API availability must be investigated before promising any metric (see
  `INTEGRATION_FEASIBILITY.md`).
- Nothing may be fabricated, estimated, or labeled as "verified" if it isn't.

## F. Creator Referrals

**Confirmed example economics (proposed, not final):**
- Creator-refers-creator: 5% of the referred creator's *qualifying campaign earnings*, paid to
  the referrer, **in addition to** (not instead of) what the referred creator earns.
  Example given: B wins $100 → A gets $5, B gets $95; a second $100 win by B adds another $5
  to A (cumulative across wins, not one-time).
- Commission only triggers on participation **and winning in an eligible paid category**.
  Unranked/unsuccessful participation produces no commission.
- Creator-refers-brand/project: 10% of what Creator League receives from that brand/project,
  "subject to further agreement."

**Confirmed intent, undefined mechanics:** The client may revise the percentage. **Both
percentages must be configurable values, not hardcoded**, and the brand-referral percentage is
explicitly not finalized ("subject to further agreement").

## G. Wallets and Payments

**Confirmed:**
- Independent/self-custody wallets preferred (e.g. Trust Wallet), not exchange wallets.
- BEP20 is the currently preferred network.
- Wallets are for *receiving* payments only — Creator League does not need wallet write-access
  for anything beyond that.
- Creator League manages payments internally; the platform calculates amounts payable; admins
  review and execute payment; payment records are visible in the creator dashboard; admins can
  see individual wallet/payment records.

**Confirmed constraint:** Never request or store seed phrases or private keys — under any
circumstance, for any reason.

**Confirmed intent, undefined mechanics:** Wallet ownership verification method, transaction
tracking approach, payment status model, and operational procedure are all explicitly described
by the client as "still require investigation" — not decided yet.

## H. Campaign Success Stories

**Confirmed:** Completed campaigns are added to a public portfolio. Possible fields: budget,
number of posts, impactful posts, total views/impressions, likes, comments, "other meaningful
results." Client suggested charts, including pie charts. **Reports must be based on actual
approved data** (i.e., this feature cannot ship against placeholder numbers once real campaigns
exist — see `IMPLEMENTATION_ROADMAP.md` for sequencing).

## I. Impact Cards

**Confirmed:** Shareable card identifying a verified Creator League creator. May show identity,
social accounts, scores, engagement stats, campaign achievements, verification status.

**Confirmed constraint:** Must never expose private financial information, wallet addresses, or
confidential campaign data.

## J. Support

**Confirmed intent:** Telegram bot/support for creators, direct support/contact for brands,
official company-domain email once finalized. **No contact details, handles, or addresses exist
yet** — none are invented in this round of documentation or in any future build step until the
client supplies them.

## Original (already-built) product scope — preserved, not reopened

The original Creator League marketing site and its five product routes (`/`, `/projects`,
`/projects/:slug`, `/creators`, `/creators/:slug`, `/tracking`, `/start-campaign`), its visual
identity (dark-first, violet/fuchsia/blue accents, Manrope/Inter typography, light+dark theme),
and its stack (React 19, TypeScript, Vite, Tailwind v4, React Router 7, shadcn-style
components on Radix, Framer Motion, Recharts, React Hook Form + Zod, Sonner) are confirmed
as the foundation to build on, not replace. See `PROJECT_AUDIT.md` for exactly what that
foundation currently does and does not include.
