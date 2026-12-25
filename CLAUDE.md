# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

Creator League is a frontend-only React application for a Web3 creator-marketing platform
connecting brands with vetted content creators. It combines a single-page marketing homepage
(hero, featured projects, leaderboard preview, how-it-works, performance preview, benefits,
pricing, FAQ, final CTA) with dedicated product routes for the project marketplace, creator
directory, campaign tracking dashboard, and the campaign intake form. The client's original
reference is `docs/client-reference.pdf` (six screenshots of the "Creator League" concept) — do
not delete or overwrite it.

The original public marketing site (homepage, projects marketplace, creator directory, tracking
preview, campaign intake) is still frontend-only: mock data and local/browser state
(`localStorage` for shortlists, in-memory service calls). See "Backend readiness" below for how
that service layer is structured.

**A real backend now exists** (`backend/` — Express + TypeScript + PostgreSQL + Prisma), and it
backs **real authentication** (creator registration, login/logout, admin-invited brand
onboarding, server-side session cookies) for the `/app/*` Creator/Brand/Admin portals — see
"Authenticated app shell" below and `docs/BACKEND_ARCHITECTURE_DECISION.md` /
`docs/LOCAL_SETUP.md`.

**The campaign management system is real** (Phase 2 — see `docs/CAMPAIGN_SYSTEM.md` for the full
write-up): admin campaign CRUD + lifecycle, creator discovery/application/submission, brand
review/approval, all backed by real Prisma models and server-enforced state machines, not mock
data. This covers the `campaigns`/`campaigns/:id`/`submissions`/`overview` pages under all three
`/app/*` role trees. Full picture in `docs/`: `PROJECT_AUDIT.md`, `PRODUCT_REQUIREMENTS.md`,
`SYSTEM_ARCHITECTURE.md`, `DATA_MODEL.md`, `INTEGRATION_FEASIBILITY.md`,
`SECURITY_AND_PRIVACY.md`, `IMPLEMENTATION_ROADMAP.md`, `OPEN_CLIENT_QUESTIONS.md`,
`CAMPAIGN_SYSTEM.md`.

**Sign in with Google is real** (Phase 3 — see `docs/SOCIAL_AUTH_AND_ANALYTICS.md` for the full
write-up, including the feasibility research behind it): Creator accounts can register/log in via
Google Identity Services, with the ID token independently verified server-side
(`google-auth-library`) and secure account-linking rules that can never create or sign into an
Admin or Brand account. **X sign-in and X statistics were researched and deliberately NOT
implemented** — both require a billable X API call with no free tier available to this app, which
the zero-paid-services policy rules out; `GET /api/auth/providers` and the frontend's
`XSignInButton` surface this honestly (a real disabled state, not a fake button) rather than
hiding it. In X's place, creators can submit social statistics manually for Admin review
(`src/features/social/`, `backend/src/modules/social/`) — every number is clearly labelled
self-reported, never presented as automatically verified.

**Referrals, wallets, and admin-managed payment records are real** (Phase 4 — see
`docs/PHASE4_REFERRALS_EARNINGS_WALLETS.md`): a creator referral code + redemption system
(self-referral and mutual-loop blocked, DB-unique attribution), admin-only brand-referral
attribution at invitation time, independent/self-custody wallet management (never a private key
or seed phrase field, never verified — the verification method isn't agreed), and admin-created
payment records with a validated status lifecycle (`PENDING→PROCESSING→PAID`/`FAILED`). **No
commission, revenue split, or score is calculated anywhere in this phase** — the client's own
referral/wallet/score descriptions are explicitly provisional
(`docs/PRODUCT_REQUIREMENTS.md` §F-G), so only the underlying record-keeping was built; see
`docs/OPEN_CLIENT_QUESTIONS.md` §19-23 for exactly what's deferred and why.

**Admin creator discovery and YouTube statistics sync are real** (Phase 5 — see
`docs/PHASE5_CREATOR_DISCOVERY.md`): a searchable/filterable/paginated admin creator directory
(`GET /api/admin/creators/search`, a new endpoint added *alongside* the original unpaginated
`GET /api/admin/creators` — which is kept byte-for-byte unchanged because two existing
creator-picker dropdowns depend on its exact flat shape) plus a creator detail view aggregating
profile, social accounts + metric history, referral info, and campaign participation. **YouTube
is the one platform with a genuinely free, officially-supported statistics API** (an API key,
no OAuth, no billing account, confirmed against Google's current docs) — creators can sync real
subscriber/video counts directly (`POST /api/creators/me/social-accounts/YOUTUBE/sync`), which
is the first and only place `SocialAccountStatus.METRICS_API_VERIFIED` /
`SocialMetricSource.API_VERIFIED` are ever set; every other platform (Instagram, Binance Square,
CoinMarketCap, X) stays self-reported-only, each with its own documented reason it can't be
automated today (no free API, Meta App Review required, etc. — see
`docs/PHASE5_CREATOR_DISCOVERY.md` §3). A profile-completeness percentage (0-100, five
equally-weighted real-field checks, never an eligibility gate) was added to the Creator Portal's
profile page. The public `/creators` directory was deliberately left unchanged — still Phase-0
illustrative mock data, same treatment as the public `/tracking` page (see
`docs/OPEN_CLIENT_QUESTIONS.md` §24).

**Admin account/access management is real** (Phase 6 — see
`docs/PHASE6_ADMIN_ACCOUNT_MANAGEMENT.md`): three features that were half-built in earlier phases
(a schema enum value, a security check, or a write-only log, each with no route ever using it)
are now finished. Brand invitations can be revoked
(`POST /api/admin/brand-invitations/:id/revoke`) and a still-pending invitation past its deadline
is reported as `expired` on read (never persisted as a second write path). Admin can deactivate or
reactivate a creator or brand account (`POST /api/admin/{creators,brands}/:id/status`) — the
enforcement (`require-auth.ts` re-checking `User.isActive` on every request) already existed since
Phase 1; this phase only added the trigger, and deactivation deliberately never cascades into a
deactivated account's existing campaigns/payments/wallets. A new read-only admin audit log viewer
(`GET /api/admin/audit-log`) surfaces `AuditLog` rows that every phase has been writing since
Phase 1 with no prior way to see them. `/app/admin/brands` is no longer a placeholder. **No
password-reset flow and no notification system were built** — both would need a product/policy
decision not recorded anywhere in this project's documentation, so both are recorded as open
questions (`docs/OPEN_CLIENT_QUESTIONS.md` §27-28) rather than guessed at.

**Brand billing and manual payment verification are real** (Phase 8 — see
`docs/PHASE8_BRAND_BILLING.md` for the full write-up): a second, deliberately separate money-flow
from Phase 4's Creator payouts — brands paying the platform *in*, by manual bank transfer, never
automated. Admin creates invoices for a brand (optionally tied to a campaign, never auto-generated
from `Campaign.totalBudget`), with either a flat amount or itemized line items, and issues them;
the brand sees issued invoices, admin-configured per-currency bank transfer instructions
(`BankInstructions`, never invented account details — a clear "contact the administrator" message
shows until one is configured), and submits payment proof (amount/date/method/reference + a
JPG/PNG/PDF receipt, its real file content sniffed server-side via magic bytes, never trusted by
filename or MIME type). Admin reviews each submission and either rejects it (reason required,
never touching the invoice's paid amount) or verifies it, which — inside one transaction — creates
a separate, DB-uniqueness-guaranteed `IncomingPayment` record and recalculates the invoice's status
from the live sum of verified payments (`UNPAID → PARTIALLY_PAID → PAID`, partial payments and
multiple submissions both first-class). Admin can also record a payment with no prior submission
for money that arrived outside the platform, always clearly marked as admin-recorded. Evidence
files are stored outside any public path and served only through an authenticated,
ownership-checked streaming route (`Content-Disposition: attachment`, never `inline`) — a brand
can never retrieve another brand's evidence or invoice, verified both by automated tests and real
browser-based security QA. `OVERDUE` and amount-paid/outstanding figures are never stored, only
computed at read time (the same "expired-on-read" pattern Phase 6 established for
`BrandInvitation`), and finance totals are grouped by currency rather than ever summed together.

**Browser password-manager support and "Remember me" are real** (Phase 9 — see
`docs/PHASE9_REMEMBER_ME.md` for the full write-up): the login form uses
`autocomplete="username"`/`"current-password"` (also applied to the Creator registration email
field) so Chrome and other browser password managers can recognize and offer to save/update
credentials — the existing registration/accept-invite/change-password forms already had correct
`new-password`/`current-password` autocomplete values from earlier phases and needed no changes.
A **"Remember me" checkbox** on `/login` (default unchecked) controls session persistence via the
*existing* `express-session` + `connect-pg-simple` architecture — no new auth mechanism, no JWT,
no second session table. Unchecked issues a true browser-session cookie (no `Max-Age`/`Expires` at
all — the browser drops it on close), store-side capped at a 1-day sliding inactivity window
regardless. Checked (`rememberMe: true`, honored identically by `/api/auth/login` and
`/api/auth/google`) sets `req.session.cookie.maxAge` to 14 days, which `express-session` derives
`cookie.expires` from — the one value both the `Set-Cookie` header and connect-pg-simple's own
store-side `expire` column read, so the two can never disagree. **This corrected an undocumented
pre-existing default**, discovered during this phase's required inspection: every session before
Phase 9 silently got a fixed 7-day persistent cookie regardless of any user choice (there was no
"remember me" to turn off) — making "unchecked" actually mean something required introducing real
session-vs-persistent-cookie behavior for the first time, not just preserving an existing
distinction that never existed. Logout, password-change-invalidates-other-sessions, and
account-deactivation all continue to work identically regardless of whether the session being
invalidated is persistent or not — none of that logic is session-lifetime-aware, by design.

## Commands

```bash
npm install        # install dependencies
npm run dev         # start the Vite dev server (http://localhost:5173)
npm run build        # tsc -b (typecheck) then vite build to dist/
npm run typecheck     # tsc -b --noEmit, no bundling
npm run lint         # eslint .
npm run preview      # serve the production build locally
npm run test        # vitest run (one-shot)
npm run test:watch    # vitest, watch mode
```

Tests live next to the file they cover (`*.test.ts(x)`), run via Vitest + React Testing Library
(`vitest.config.ts` merges into `vite.config.ts`; setup file at `src/test/setup.ts` registers
RTL's `afterEach(cleanup)` manually since `globals: true` is intentionally off — import
`describe`/`it`/`expect`/etc. from `"vitest"` explicitly in new test files, don't assume they're
ambient).

## Architecture

### Routing & the hybrid homepage

The defining architectural constraint of this app is the **hybrid single-page + multi-route**
navigation model:

- `/` is one continuous scrolling page containing every marketing section (hero, featured
  projects, creator leaderboard, how it works, campaign performance, benefits, pricing, FAQ,
  final CTA). Pricing and FAQ are **sections of the homepage, not routes** — don't add
  `/pricing` or `/faq` routes.
- `/projects`, `/projects/:slug`, `/creators`, `/creators/:slug`, `/tracking`, and
  `/start-campaign` are dedicated, fully separate pages sharing the same navbar/footer shell.

Route paths and homepage section ids are centralized and must stay the single source of truth:

- `src/constants/routes.ts` — `ROUTES` object (path builders for dynamic routes).
- `src/constants/sections.ts` — `HOME_SECTIONS` map + `HOME_SECTION_ORDER` (document order, used
  for scroll-spy tie-breaking).
- `src/constants/navigation.ts` — `NAV_ITEMS`, each declaring a `NavTarget`:
  `{ type: "route" }`, `{ type: "section" }`, or `{ type: "home-top" }`.

**Never hardcode `href="#section-id"` or raw path strings in a component.** Always resolve
navigation through `useSectionNav()` (`src/hooks/use-section-nav.ts`), which:

- Navigates directly via React Router for `route` targets.
- Scrolls in place (`scrollToId` / `scrollToTop`) if already on `/`.
- Otherwise navigates to `/` and passes the target through router `state.scrollTarget`, which the
  homepage consumes on mount via `useConsumeScrollTarget()`
  (`src/hooks/use-consume-scroll-target.ts`). That hook waits for the target element to exist
  (polling with `requestAnimationFrame`, not a fixed timeout — see `src/utils/scroll.ts`), scrolls
  to it, then clears the router state via `navigate(..., { replace: true, state: null })` so
  back/forward doesn't re-trigger the scroll.

Active-state highlighting in the navbar uses `useActiveSection()`
(`src/hooks/use-active-section.ts`), an IntersectionObserver-based scroll-spy enabled only when
`pathname === "/"`. Dedicated routes are highlighted by path prefix instead (see
`isItemActive` in `src/components/navigation/navbar.tsx`).

`src/app/layouts/scroll-manager.tsx` resets scroll to top on every route change **except** when
the navigation state carries a `scrollTarget` (so the home-section flow above isn't fought by a
generic "scroll to top on route change" reset).

### Layout

`src/app/router/index.tsx` defines a single `RootLayout` wrapping every route (`src/app/layouts/root-layout.tsx`):
Navbar + `<Outlet />` + Footer + Sonner `<Toaster>` + `ScrollManager`. All pages are lazy-loaded
(`React.lazy` + `Suspense`) behind `PageLoader`.

### Authenticated app shell (`/app/*`)

A second, separate top-level route tree (sibling to the `RootLayout` tree, not nested inside
it) renders `AppLayout` (`src/app/layouts/app-layout.tsx`) for everything under `/app` — a
role-aware sidebar/topbar shell, distinct from the public marketing navbar. Three role branches
hang off it (`/app/creator/*`, `/app/brand/*`, `/app/admin/*`), each gated by `RouteGuard`
(`src/app/layouts/route-guard.tsx`), a pathless layout route that renders its children via
`<Outlet/>` only if the current session's role matches, otherwise redirects to
`/app/unauthorized`. `/app` itself has no page — `AppIndexRedirect` sends the visitor to their
own portal root (or `/login` if unauthenticated).

**`AuthProvider` (`src/app/providers/auth-provider.tsx`) is backed by the real `backend/` API.**
`useAuth()` holds only `{ id, email, role }` in React state for the current page load — never in
`localStorage` — and re-derives it from the server on every fresh mount via `authService.me()`
(`src/services/api-client.ts` + `src/services/auth.service.ts`), which hits
`GET /api/auth/me` against the httpOnly session cookie the backend set at login. `session.role`
always comes from whatever the backend decided from its own database; there is no code path
anywhere in the frontend that reads a role out of anything the client itself sent.
`/login` is a real email+password form (now also offering **Sign in with Google**, Creator-only —
see `docs/SOCIAL_AUTH_AND_ANALYTICS.md`); `/join` is real creator registration (same Google option,
plus a permanently-disabled, honestly-labelled X button); brands are onboarded via
`/accept-invite/:token` (admin-generated invitation link — see `docs/LOCAL_SETUP.md`). **Still
true regardless:** `RouteGuard`/`AppLayout` are a UI convenience,
not a security boundary — every backend endpoint independently re-checks role/ownership from the
session (see `backend/src/middleware/require-auth.ts`, `require-role.ts`, and
`docs/SECURITY_AND_PRIVACY.md`); nothing about a working-looking frontend guard should be taken
as proof an endpoint is actually protected.

Per-role nav items and routes are centralized the same way the public site does it:
`src/constants/app-routes.ts` (`APP_ROUTES`) and `src/constants/app-navigation.ts`
(`PORTAL_NAV_GROUPS` — labeled sections per `Role`, e.g. Admin's People/Campaigns/Financial
Management/System; `PORTAL_NAV_ITEMS` is a flattened derived view of the same
data for anything that just needs "every route for this role"; `PORTAL_ROOT`;
`PORTAL_ACCOUNT_ROUTE` — the Profile/Account page each role's account menu links to). Phase 10 (see
`docs/PHASE10_PORTAL_NAVIGATION.md`) rebuilt the shared shell itself: `AppLayout` is a
non-scrolling `h-dvh` flex row with exactly two independently-scrolling regions (the sidebar's own
nav list, and `<main>`) instead of the whole document scrolling — `PortalSidebar` (desktop,
`lg:` and up) and `PortalMobileDrawer` (`< lg`, Radix `Dialog`-based — gets Escape-to-close and
background-scroll-lock for free from the same primitive the public site's `MobileNav` already
uses) both render the identical `PortalNavList` + `AccountMenu` shared components, so there is one
implementation of "what the nav looks like and how the active route is highlighted," not two
hand-maintained copies. The user's email is never permanently shown in the sidebar/header
anymore — `AccountMenu`'s compact avatar+name trigger (falling back to a role label like "Admin
account," never the raw email, when no profile name exists) opens a dropdown with the email,
a link to `PORTAL_ACCOUNT_ROUTE[role]`, and logout. The 28 portal pages under
`src/pages/{creator,brand,admin}/` are a mix: campaign-related pages (`overview`, `campaigns`,
`campaigns/:id`, `campaigns/new`, `campaigns/:id/edit`, `submissions`) are real, backed by the
Phase 2 campaign management system (`docs/CAMPAIGN_SYSTEM.md`); the creator `profile`/`analytics`
and admin `social-metrics` pages are real, backed by Phase 3
(`docs/SOCIAL_AUTH_AND_ANALYTICS.md`); the creator `referrals`/`wallet`/`earnings` and admin
`referrals`/`payouts` pages are real, backed by Phase 4
(`docs/PHASE4_REFERRALS_EARNINGS_WALLETS.md`); the admin `creators` list page and the
`creators/:id` detail page are real, backed by Phase 5's searchable creator directory
(`docs/PHASE5_CREATOR_DISCOVERY.md`); the admin `brands` page (invitation create/list/revoke,
account activation) and the new `audit-log` page are real, backed by Phase 6
(`docs/PHASE6_ADMIN_ACCOUNT_MANAGEMENT.md`). The Admin `success-stories` and `support` pages —
previously routed, role-guarded placeholders — were removed outright (not deferred) along with
their "Content & Support" nav group: investigation confirmed neither had any backing feature, API
endpoint, Prisma model, or dependency anywhere else in the app (the client's own
`PRODUCT_REQUIREMENTS.md` §H "Campaign Success Stories" concept and `OPEN_CLIENT_QUESTIONS.md` §9
"Final support channel details" remain open/unimplemented product questions, not retracted
features — either can be rebuilt from those docs once the client supplies real content/decisions).
The shared `PortalPlaceholder` component (`src/components/shared/portal-placeholder.tsx`) is kept,
currently unreferenced, for any future roadmap phase that needs a routed-but-unbuilt page again —
don't confuse it with `EmptyState` (used for "no search results" inside an already-working
feature); they solve different problems.

### Feature-oriented structure

```
src/
  app/
    router/         single router definition (public tree + /app tree)
    layouts/        RootLayout, ScrollManager, AppLayout, RouteGuard, AppIndexRedirect
    providers/      ThemeProvider (real), AuthProvider (mock — see above)
  components/
    ui/           hand-built shadcn-style primitives (button, card, dialog, select, tabs, ...)
    shared/       cross-feature building blocks (Container, SectionHeading, EntityAvatar,
                  EmptyState, PortalPlaceholder, Footer, PageLoader, ThemeToggle, ConfirmDialog,
                  AccountStatusToggle (Phase 6, shared by the creator-detail and brands pages),
                  AccountMenu (Phase 10 — the one place a user's email appears in the portal shell,
                  shared identically by PortalSidebar and PortalMobileDrawer))
    navigation/   Navbar, MobileNav (public), PortalSidebar/PortalMobileDrawer/PortalNavList
                  (authenticated shell — Phase 10, see docs/PHASE10_PORTAL_NAVIGATION.md)
    sections/     homepage-only section components (one file per HOME_SECTIONS entry)
  features/
    auth/         login/register/accept-invitation Zod schemas + CreatorRegisterForm, plus Phase 3's
                  GoogleSignInButton, XSignInButton (permanently disabled), useAuthProviders hook
    projects/     ProjectCard, filters, application dialog + its Zod schema, useProjects hook
    creators/     CreatorRow, useShortlist (localStorage), useCreators hook
    campaigns/    public-site brand/creator intake forms + Zod schemas (the /start-campaign lead form — distinct from campaign-management below)
    campaign-management/  real Phase 2 campaign system UI: status/application/submission badges,
                  shared create/edit CampaignForm, per-role panels under components/{admin,creator,brand}/
    social/       real Phase 3 social-account/statistics UI: profile edit form, onboarding banner,
                  per-platform SocialAccountCard (profile URL + manual metrics submission/history,
                  plus Phase 5's real "Sync from YouTube" button where enabled),
                  MetricsTrendChart, AdminSocialMetricsPanel (review queue), plus Phase 5's
                  ProfileCompletenessMeter and ProfileVisibilityCard — see
                  docs/SOCIAL_AUTH_AND_ANALYTICS.md and docs/PHASE5_CREATOR_DISCOVERY.md
    finance/      real Phase 4 referral/wallet/payment UI: status badges, ReferralCodeCard,
                  RedeemReferralForm, AddWalletDialog, WalletCard, CreatePaymentDialog,
                  AdminReferralsPanel, AdminPaymentsPanel, AdminWalletsList — see
                  docs/PHASE4_REFERRALS_EARNINGS_WALLETS.md
    admin/        real Phase 6 UI: CreateInvitationDialog (two-step: form, then one-time
                  copyable acceptance link) — see docs/PHASE6_ADMIN_ACCOUNT_MANAGEMENT.md
    tracking/     PerformanceAreaChart (Recharts), StatTile, CreatorPerformanceTable, ApprovalHistory
    pricing/      PricingCard
    faq/          FaqAccordion
  pages/          one file per route, composed from features/sections — kept thin
    creator/      campaigns/campaigns:id/overview (Phase 2), profile/analytics (Phase 3), and
                  referrals/wallet/earnings (Phase 4) are real; there is no impact-card page —
                  an earlier placeholder of that name was later excluded from the roadmap
                  entirely (see docs/CREATOR_PORTAL_IMPLEMENTATION_PLAN.md decision 8) and does
                  not exist anywhere in current source
    brand/        campaigns/campaigns:id/overview are real (Phase 2); profile is real too — a
                  backend-connected `GET`/`PATCH /api/brands/me` (requireAuth + requireRole
                  ("BRAND"), scoped to req.user.id only), with the same load/error/retry
                  pattern as the pages above and a real update form, not a placeholder
    admin/        campaigns*/submissions/overview (Phase 2), social-metrics (Phase 3),
                  referrals/payouts (Phase 4), creators/creators:id (Phase 5), and
                  brands/audit-log (Phase 6) are real — the former success-stories/support
                  placeholder pages and their nav group were removed (see "Authenticated app
                  shell" above)
  data/           static mock datasets (projects, creators, tracking, pricing, faq, stats)
  services/       async "repository" functions wrapping data/ (see below), plus
                  api-client.ts (real fetch wrapper: credentials+CSRF, see backend/),
                  auth.service.ts (real calls to backend/src/modules/auth, incl. Google sign-in),
                  creator-profile.service.ts / admin-social-metrics.service.ts (Phase 3, extended
                  in Phase 5 with profileCompleteness + syncSocialAccount()),
                  creator-finance.service.ts / admin-finance.service.ts (Phase 4),
                  admin-directory.service.ts (Phase 5's searchCreators()/getCreatorDetail(),
                  added alongside — not replacing — its existing listCreators()/listBrands();
                  extended in Phase 6 with createBrandInvitation()/listBrandInvitations()/
                  revokeBrandInvitation(), setCreatorActiveStatus()/setBrandActiveStatus(), and
                  listAuditLog())
  types/          shared domain interfaces (Project, Creator, CampaignOverview, PricingPlan,
                  FaqItem, auth.ts: Role/Session) plus campaign-management.ts, social.ts,
                  finance.ts, admin-creator.ts (Phase 5), and admin-account.ts (Phase 6:
                  AdminBrandInvitation, AuditLogEntry) — all real-backend-model types,
                  deliberately excluded from this barrel — see each file's own header comment
                  for why
  hooks/          cross-cutting hooks (use-section-nav, use-active-section, use-local-storage,
                  use-google-identity-script, ...)
  constants/      routes, sections, navigation, app-routes, app-navigation, platform→icon map,
                  status→badge-variant maps
  utils/          cn (clsx+tailwind-merge), format (numbers/dates), scroll, color (avatar gradients)
  test/           Vitest setup (RTL cleanup registration)
```

When a component is needed by more than one feature or by both a homepage section and a
dedicated page (e.g. `ProjectCard`, `CreatorRow`, `PerformanceAreaChart`), it lives in
`features/<domain>/components/`, not duplicated per page.

### Backend readiness (mock service layer)

Pages and sections never import `data/*` directly for anything the user can search, filter, sort,
or submit — they go through `services/*.service.ts`, which currently wrap the static arrays in
`data/` with a simulated network delay (`services/async.ts#simulateLatency`). This keeps loading
states real (skeletons actually show) and means swapping in real HTTP calls later only requires
rewriting the inside of these service functions — call sites (`projectsService.list(...)`,
`creatorsService.getBySlug(...)`, `trackingService.getOverview()`, `pricingService.list()`,
`faqService.list()`, `applicationsService.submit(...)`, `campaignIntakeService.submit(...)`)
should not need to change.

`src/features/creators/hooks/use-shortlist.ts` is the one piece of real client-side persistence
(`localStorage`, via `src/hooks/use-local-storage.ts`) — shortlisting is treated as a genuine
local-only feature, not a stand-in for a backend.

### Backend (`backend/`)

A separate Node project (own `package.json`, own `node_modules`, own `.env`/`.env.test`) — see
`docs/LOCAL_SETUP.md` for full run instructions. Express + TypeScript + PostgreSQL + Prisma,
Argon2id password hashing, server-side sessions (`express-session` + `connect-pg-simple`,
**not** JWT — needed so a suspended user's access can be revoked instantly), and a stateless
HMAC double-submit CSRF scheme (`backend/src/middleware/csrf.ts`) that works even for
pre-login requests. Session cookie lifetime is "remember me"-dependent (Phase 9,
`backend/src/middleware/session.ts`): a true browser-session cookie by default (store-side capped
at a 1-day sliding inactivity window via the store's own `ttl`), or a 14-day persistent cookie
(`PERSISTENT_SESSION_MAX_AGE_MS`) when the login form's checkbox was checked — see
`docs/PHASE9_REMEMBER_ME.md`. No path aliases in backend TS config — Node's `NodeNext` module resolution
doesn't rewrite them at runtime, so backend imports are always relative with explicit `.js`
extensions (even though the source files are `.ts`); don't reintroduce `@/*` there without also
adding a path-rewriting build step. `backend/prisma/migrations/` is hand-authored SQL for the
initial auth schema, the Phase 2 campaign-management schema, the Phase 3 social-auth/metrics
schema, the Phase 4 referral/wallet/payment schema, Phase 5's single-value `AuditAction` enum
addition, and Phase 6's two-value `AuditAction` addition for account activation (see the comment
at the top of each migration file for why — a sandbox-specific constraint, not a recommendation)
— on a normal machine, `prisma migrate dev` generates these normally; treat the existing
migrations as the committed baseline, not something to regenerate.
Also now depends on `google-auth-library` (official, free, open-source — verifies Google ID
tokens server-side; see `docs/SOCIAL_AUTH_AND_ANALYTICS.md`). Phase 5's YouTube sync uses only
native `fetch` — no new HTTP client dependency.

### Design system

All design tokens live in `src/styles/globals.css` as CSS variables mapped through Tailwind v4's
`@theme inline` block (colors, radii, fonts, keyframes) — there is no `tailwind.config.js`
(Tailwind v4 is configured via the `@tailwindcss/vite` plugin + CSS, not a JS config file).

The app supports **light and dark themes**, dark by default. `:root` holds the light-mode token
values and `.dark` holds the dark-mode values (same variable names, different values) — add any
new color token to both blocks, never just one. Theme state lives in
`src/app/providers/theme-provider.tsx` (`useTheme()`), toggled via
`src/components/shared/theme-toggle.tsx`, persisted to `localStorage`
(`creator-league:theme`), and applied pre-paint by an inline script in `index.html` to avoid a
flash of the wrong theme. When adding any new literal Tailwind color utility (e.g.
`text-emerald-400`) instead of a semantic token, pair it with a `dark:` variant — several
status-color spots in the codebase do this (see `badge.tsx`, `approval-history.tsx`) because
light pastel shades that read fine on a dark surface lose contrast on a light one.

Headings (`h1`–`h6`) render in **Manrope** app-wide via a single base-layer rule in
`globals.css`; body/UI text stays on **Inter**. Both are loaded via the Google Fonts `<link>` in
`index.html` — don't add a second font-loading mechanism.

Components in `components/ui/` follow shadcn/ui conventions (Radix primitives + `cva` variants +
`cn()` from `utils/cn.ts`) but were hand-written rather than scaffolded via the shadcn CLI.

## Conventions

- Path alias `@/*` → `src/*` (configured in both `vite.config.ts` and `tsconfig.app.json`).
- Icons: `lucide-react` only. Platform icons (X, YouTube, TikTok, Instagram, Farcaster, Discord)
  are mapped once in `src/constants/platform-icons.tsx` — don't inline icon-per-platform
  conditionals elsewhere.
- Status badges: `CAMPAIGN_STATUS_META` / `DELIVERABLE_STATUS_META` in `src/constants/status.ts`
  centralize label + badge variant per status enum value.
- Avatars: `EntityAvatar` (`src/components/shared/entity-avatar.tsx`) renders initials on a
  deterministic gradient (hashed from the name via `utils/color.ts`) — used in place of any
  external/placeholder image URLs, per the "no broken images" requirement.
- Forms: React Hook Form + Zod resolver, one schema per form in the owning feature's `types/`
  folder (`features/projects/types/application-schema.ts`,
  `features/campaigns/types/intake-schema.ts`). Brand vs. creator intake are two separate forms
  with two separate schemas/`useForm` instances (not one discriminated-union form), toggled by a
  parent component that lifts only the success/reference-id state.
- Toasts: `sonner`, configured once in `RootLayout`.

## Known limitations

- Test coverage: frontend route/role-isolation + auth provider (17 tests — nav-item-count
  assertions were updated for Phase 3's and Phase 6's new real nav items, but no new RTL tests
  were added for the Phase 2-6 screens themselves; see `docs/CAMPAIGN_SYSTEM.md` §10,
  `docs/SOCIAL_AUTH_AND_ANALYTICS.md` §10, `docs/PHASE5_CREATOR_DISCOVERY.md` §8, and
  `docs/PHASE6_ADMIN_ACCOUNT_MANAGEMENT.md` §7), backend auth + authorization + brand-invitation
  lifecycle (create/accept/revoke/expiry) + full campaign management + Google sign-in/account-
  linking + social-metrics submission/review + referrals/wallets/payments + Phase 5's admin
  creator directory/detail + YouTube statistics sync + Phase 6's account activation/audit log
  viewer (234 tests, via Supertest, against a real Postgres test database — see
  `backend/tests/`; `google-auth-library` is mocked, so no test ever makes a real network call to
  Google, and `fetch` is mocked for every YouTube sync test, so none ever calls Google's YouTube
  Data API or X at all). Does not yet cover the original public-site features
  (projects/creators/tracking/etc.) — those are still only verified by build/lint/manual browsing.
- Browser-level UI verification (console errors, visual rendering, click-through nav flows) could
  not be completed in this sandboxed environment — Playwright's Chromium download stalled with no
  network route to its CDN (same Application Control restriction mentioned under "Backend"
  above). Verification here is: clean `tsc -b`, clean `vite build`, clean `vitest run`, clean
  `eslint` on both frontend and `backend/`, and real HTTP-level smoke tests against a running
  backend (curl with matching CORS `Origin` headers, cookie jars, CSRF tokens) confirming
  register/login/logout/session-persistence/cross-role-rejection actually work end-to-end against
  a live local Postgres database — not just mocked. Open `npm run dev` (both apps) in an actual
  browser before sign-off to confirm interactive behavior.
- `npm audit` reports one high-severity advisory in `zod` (GHSA-mrhx-c7xc-m3w5, memory exhaustion
  on oversized constrained collections) in **both** the frontend and `backend/`. The fix is
  `zod@4`, a breaking major-version upgrade that would touch every existing form schema on both
  sides — deliberately not done as a drive-by part of this milestone. Treat as a tracked, open
  item, not something to silently ignore or silently force.
- No self-serve password reset and no notification system (email or in-app) exist yet — both
  would need a product/policy decision not recorded anywhere in this project's documentation; see
  `docs/OPEN_CLIENT_QUESTIONS.md` §27-28.
