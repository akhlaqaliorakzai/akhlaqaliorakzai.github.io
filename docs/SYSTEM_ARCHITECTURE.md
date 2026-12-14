# System Architecture — One App, Four Access Areas

Status: proposal for review. Nothing in this document has been implemented.

## 1. The core architectural fact to accept first

The current app (`PROJECT_AUDIT.md`) is a 100%-client-side SPA: every "service" is a
`setTimeout` wrapping a static array, there is no session, no database, and no server. None of
that is a flaw in what was built — it was correctly scoped as a frontend-only marketing site.
But it means **this expansion cannot be done as a frontend-only change.** Real authentication,
role permissions that can't be bypassed by editing client state, brand/creator data isolation,
wallet linkage, and payment records all require a real backend + database + session mechanism.
This document assumes that backend will exist; it focuses on how the *existing React app*
should be shaped to consume it.

## 2. One app, role-based areas — not four apps

The client's requirement ("everything under one website, separate experiences by role") maps
cleanly to: **one deployed frontend, one deployed API, role-based routing on both sides.** Do
not split this into separate apps per portal — that would duplicate the navbar/footer/design
system work already done and complicate auth/session sharing for no benefit.

Proposed top-level split:

```
Public site        — unauthenticated, exactly today's RootLayout + marketing routes, plus additions
Authenticated app   — new AppLayout, mounted at /app, gated by session, branches by role
```

## 3. Proposed routes

### 3.1 Public (extends what exists — nothing here removes current routes)

| Route | Status | Purpose |
|---|---|---|
| `/` | exists | Homepage |
| `/projects`, `/projects/:slug` | exists | Project marketplace (keep) |
| `/creators`, `/creators/:slug` | exists | Public creator directory (keep — this is the public-facing leaderboard, distinct from the private creator dashboard below) |
| `/tracking` | exists, needs scoping decision | See §5 — this page's future depends on whether it stays a public demo/preview or is retired in favor of the brand portal's real per-campaign view. Recommend keeping it as a public illustrative "see how tracking looks" page and building the *real* thing inside `/app/brand/*`, rather than overloading one route with two meanings. |
| `/start-campaign` | exists | Keep as the brand enquiry / creator lead-interest form it already is |
| `/success-stories` | new | Public campaign case-study portfolio (Report H). Reuses `Container`/`SectionHeading`/card patterns; new Recharts pie-chart usage. |
| `/join` or `/register` | new | Real creator **account creation** entry point — distinct from the existing `/start-campaign` lead form. Starts the X-OAuth-first registration flow (see `INTEGRATION_FEASIBILITY.md` for whether X login is actually viable before committing to this as *the* auth method). |
| `/login` | new | Single login entry for all roles; role is resolved server-side after authentication, never chosen by the user. |

### 3.2 Authenticated shell

A new `AppLayout` (sibling to the existing `RootLayout`, not a replacement for it) wraps every
`/app/*` route: different nav (role-aware sidebar/topbar, not the marketing navbar), same design
tokens/theme system. `/app` itself redirects to the correct portal root based on the logged-in
user's role; a user with no valid session is redirected to `/login`.

**Creator Portal** — `/app/creator/*`

| Route | Purpose |
|---|---|
| `/app/creator` | Overview: scores (once defined), recent activity, active campaigns |
| `/app/creator/profile` | Own profile + connected social accounts (connect/disconnect X, CMC, Binance Square, Instagram, YouTube) |
| `/app/creator/campaigns` | Browse open campaigns/opportunities (can reuse `ProjectCard`/filter patterns from today's `/projects`) |
| `/app/creator/campaigns/:id` | Own application + submission status for one campaign |
| `/app/creator/earnings` | Earnings & payment history (read-only; admin is the only writer) |
| `/app/creator/referrals` | Own referral code/link, referred creators/brands, commission ledger |
| `/app/creator/wallet` | Connect/view independent wallet address for payouts |
| `/app/creator/impact-card` | Generate/preview/share the public Impact Card |

**Brand Portal** — `/app/brand/*`

| Route | Purpose |
|---|---|
| `/app/brand` | Overview: list of own campaigns only |
| `/app/brand/campaigns/:id` | One campaign: assigned creators, performance, deliverables (reuses `PerformanceAreaChart`, `CreatorPerformanceTable` patterns) |
| `/app/brand/campaigns/:id/content` | Content review queue — approve/reject creator posts for that campaign |
| `/app/brand/profile` | Brand's own account/contact details |

**Admin Portal** — `/app/admin/*`

| Route | Purpose |
|---|---|
| `/app/admin` | Operational overview |
| `/app/admin/creators`, `/app/admin/creators/:id` | Manage creators; full record incl. socials, scores, wallet, payment history |
| `/app/admin/brands`, `/app/admin/brands/:id` | Manage brands and their access |
| `/app/admin/campaigns`, `/app/admin/campaigns/:id` | Create/manage campaigns, assign creators |
| `/app/admin/submissions` | Cross-campaign submission/approval review queue |
| `/app/admin/referrals` | Referral & commission ledger, configurable percentages (per `PRODUCT_REQUIREMENTS.md` §F, these must be editable, not hardcoded) |
| `/app/admin/payouts` | Payment review & execution tracking |
| `/app/admin/success-stories` | Manage public portfolio content (feeds `/success-stories`) |
| `/app/admin/support` | Support/verification queue |

## 4. Role & permission model

- Roles: `creator`, `brand`, `admin`. (Whether admin needs internal permission tiers — e.g.
  "can issue payouts" vs. "read-only support staff" — is an open question, see
  `OPEN_CLIENT_QUESTIONS.md`; the model below supports adding sub-permissions later without
  a redesign.)
- Role is a **server-issued, server-verified** claim (session/JWT), never a client-side
  assumption. The frontend's job is to (a) route correctly based on the role it's told, and
  (b) hide UI the user isn't permitted to use — but the backend must independently re-check
  permission on every request, because client-side route guards are a UX convenience, not a
  security boundary. (Expanded in `SECURITY_AND_PRIVACY.md`.)
- Ownership scoping is the operative rule for both Brand and Creator portals: every
  brand-scoped query is implicitly filtered to "campaigns owned by *this* brand ID," and every
  creator-scoped query to "records owned by *this* creator ID." The frontend never passes
  "which brand/creator" as an open parameter for arbitrary IDs when rendering **a user's own**
  data — it relies on the authenticated session to imply the scope. ID-based routes
  (`/app/admin/creators/:id`) are only reachable by `admin`.

## 5. What changes vs. what's additive, in the existing app

- **Additive, no conflict**: all new `/app/*` routes, `/success-stories`, `/join` (or
  `/register`), `/login`. None of these collide with existing paths.
- **Needs a decision, not a rewrite**: `/tracking`. Recommend leaving it as a public
  illustrative page (rename its copy if needed to make clear it's a sample/demo view) and
  building the authenticated, brand-scoped version fresh under `/app/brand/campaigns/:id`,
  rather than retrofitting access control onto a page that was designed to be public.
- **Unaffected**: `/`, `/projects*`, `/creators*`, `/start-campaign`, theming, design system,
  existing components. None of this needs to change for the portals to be built.

## 6. Frontend structural additions (naming follows existing conventions)

Following the existing centralization pattern (`constants/routes.ts`, `constants/sections.ts`,
`constants/navigation.ts`):

```
src/
  app/
    providers/
      auth-provider.tsx        # new — session/role state, mirrors theme-provider.tsx's shape
      theme-provider.tsx       # existing, unchanged
    layouts/
      root-layout.tsx          # existing, unchanged — public site shell
      app-layout.tsx           # new — authenticated shell (role-aware sidebar/topbar)
      route-guard.tsx          # new — redirects unauthenticated/wrong-role access
  constants/
    app-routes.ts              # new — APP_ROUTES object, mirrors routes.ts conventions
    app-navigation.ts          # new — per-role nav item lists, mirrors navigation.ts
  features/
    auth/                      # new — login, registration, session hooks
    creator-portal/            # new
    brand-portal/              # new
    admin-portal/              # new
  services/                    # existing services stay mock until a real API exists;
                                # new portal services follow the exact same
                                # function-signature-first pattern already established
                                # (see "Backend readiness" in CLAUDE.md)
```

This keeps the new work additive and consistent with how the project already organizes itself,
rather than introducing a second architectural convention alongside the first.

## 7. Backend shape (for planning purposes — not being built in this phase)

A conventional REST or GraphQL API + relational database (see `DATA_MODEL.md`) sitting behind
the existing `services/*.service.ts` call signatures is sufficient; nothing about the confirmed
requirements needs a more exotic architecture (no requirement here calls for real-time
websockets, for example — "real-time analytics may not be possible or economical" was the
client's own caveat). OAuth token exchange for X (and optionally the other platforms) and
payment-record management are the two subsystems that need the most deliberate backend design;
both are expanded in `INTEGRATION_FEASIBILITY.md` and `SECURITY_AND_PRIVACY.md`.
