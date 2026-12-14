# Project Audit — Existing Implementation

Status: Audit only. No code changed as part of this report.
Scope: everything currently in `src/` as of this audit, verified by direct inspection
(file tree, `package.json`, `CLAUDE.md`, router, pages, components, data, services, types, styles).

Legend:

- ✅ **Implemented and working** — built, wired up, functions as intended within its stated scope (mock data).
- 🟡 **Partially implemented** — some of the behavior exists but is incomplete relative to the new requirements.
- 🧩 **UI-only / mock data** — a real UI exists but there is no real data, persistence, or backend behind it.
- ⛔ **Missing** — nothing exists yet, by any name, anywhere in the repo.
- 🔧 **Needs refactoring** — exists and works, but its current shape will not survive the role/portal expansion as-is.

## 1. Public website

| Feature | Status | Notes |
|---|---|---|
| Homepage (`/`), single continuous scroll | ✅ | `src/pages/home-page.tsx` composes 9 sections (`hero`, `featured-projects`, `creator-leaderboard`, `how-it-works`, `campaign-performance`, `benefits`, `pricing`, `faq`, `start-campaign` CTA). Section ids centralized in `src/constants/sections.ts`. |
| Sticky nav, mobile nav, scroll-spy, cross-route section nav | ✅ | `src/hooks/use-section-nav.ts`, `use-active-section.ts`, `use-consume-scroll-target.ts`, `src/components/navigation/*`. This is the most mature subsystem in the app and should be preserved as-is. |
| Projects marketplace (`/projects`) — search/filter/sort/load more | ✅ | `src/pages/projects-page.tsx` + `src/features/projects/*`. All 12 projects are static mock data (`src/data/projects.ts`). |
| Project details (`/projects/:slug`) | ✅ | `src/pages/project-details-page.tsx`. Includes a "Join Campaign" application dialog. |
| Creator directory (`/creators`) — tabs/search/sort/shortlist | ✅ | `src/pages/creators-page.tsx` + `src/features/creators/*`. 12 mock creators (`src/data/creators.ts`). |
| Creator profile (`/creators/:slug`) | 🔧 | Works today as a **public, unauthenticated profile page** — anyone can view anyone's profile, campaign history and rate card. This is the right shape for a public directory entry, but it is **not** a private creator dashboard and must not be confused with one when building the Creator Portal (see `SYSTEM_ARCHITECTURE.md`). |
| Campaign tracking dashboard (`/tracking`) | 🔧 | `src/pages/tracking-page.tsx`. Shows **one single hardcoded aggregate "campaign"** (`src/data/tracking.ts` → `CAMPAIGN_OVERVIEW`), not a real per-campaign or per-brand view. Structurally close to what a Brand Portal's campaign-monitoring screen needs, but it is currently a public, unscoped page with no concept of "which campaign" or "which brand is allowed to see this." |
| Start-a-campaign intake (`/start-campaign`) | ✅ (as a **public lead-gen form**) | `src/pages/start-campaign-page.tsx` + `src/features/campaigns/*`. Brand/creator toggle, two independent RHF+Zod forms, mock submission via `campaignIntakeService.submit()` (returns a fake reference id after a simulated delay — **no data is persisted anywhere**, not even client-side). This is correctly scoped as "enquiry form," not "registration." |
| Pricing section | ✅ | Homepage section only (by design — not a route). 3 static plans (`src/data/pricing.ts`). |
| FAQ section | ✅ | Homepage section only. 8 static Q&As (`src/data/faq.ts`), category-tabbed. |
| Campaign success stories / portfolio with charts (pie charts etc.) | ⛔ | Does not exist under any name. The closest existing thing (`CampaignPerformanceSection` on the homepage) is a live/mock scoreboard preview for *active* campaigns, not a public case-study archive of *completed* ones. No pie chart exists anywhere; `Recharts` is currently used only for one `AreaChart` (`PerformanceAreaChart`). |
| Creator registration entry point | ⛔ | The `/start-campaign` creator form is a **lead/enquiry form**, not an account-creating registration flow. There is no account, session, or stored identity at the end of it. |
| Brand enquiry entry point | ✅ (as enquiry) | Same `/start-campaign` form, brand side. Correctly scoped as enquiry, not onboarding. |
| Contact info / support links (Telegram, email) | ⛔ | No contact details, support links, or Telegram references exist anywhere in the codebase. (Per client instructions, these must not be invented — see `OPEN_CLIENT_QUESTIONS.md`.) |

## 2. Creator Portal

Everything in this section is **⛔ Missing**. There is no authentication, no session/user concept, no private route, and no creator-owned data anywhere in the repository. Specifically absent:

- Registration (with or without X OAuth).
- Login / session / "logged in as" state of any kind.
- Social account connection UI for X, CoinMarketCap, Binance Square, Instagram, YouTube.
- Country/region field (not present in the `Creator` type or any form).
- A private "my dashboard" distinct from the public `/creators/:slug` profile.
- Campaign participation / submission tracking beyond the mock "apply" dialog (which produces a fire-and-forget fake reference id, not a trackable application record).
- Earnings/payment history view.
- Referral views, referral codes, or commission records.
- Wallet connection of any kind.
- Builder Score, Smart Followers, Soara Score — not present in `src/types/creator.ts` or anywhere else. **Not invented in this audit either**, per instructions.
- Impact Card generation/sharing.

What *does* already exist that the Creator Portal can reuse directly: `Creator` type shape (`src/types/creator.ts`), `EntityAvatar`, `CreatorRow`, the platform-icon map (`src/constants/platform-icons.tsx` — currently covers X/YouTube/TikTok/Instagram/Farcaster/Discord, **not** CoinMarketCap or Binance Square), the Recharts-based `PerformanceAreaChart`, and the `CreatorPerformanceTable`/`ApprovalHistory` components from the tracking feature.

## 3. Brand Portal

Everything in this section is **⛔ Missing**, with one partial exception:

- `/tracking` (🔧, see above) is structurally the closest thing to a brand's "monitor my campaign" screen, but it is public, unscoped, and shows one hardcoded dataset — it has no concept of brand identity, brand-to-campaign ownership, or access restriction.
- Creator approve/reject workflow: `ApprovalHistory` (`src/features/tracking/components/approval-history.tsx`) **displays** a read-only timeline of approval-type events from static mock data. There is no actual approve/reject action, no content-submission viewer, and no mutation of any state — it cannot be mistaken for a working approval flow.
- No brand account, brand login, brand-campaign list, brand-scoped creator roster, or content review queue exists.

## 4. Admin Portal

**⛔ Entirely missing.** No admin route, no admin UI, no management screen of any kind exists in the current codebase.

## 5. Social platform integrations

**⛔ Entirely missing** as live integrations — and this is accurate to say plainly, not just "partial":

- No OAuth flow, no API client, no token exchange, no stored credentials for X, CoinMarketCap, Binance Square, Instagram, or YouTube anywhere in the repo.
- `src/types/project.ts`'s `Platform` union (`"X" | "YouTube" | "TikTok" | "Instagram" | "Farcaster" | "Discord"`) and `src/constants/platform-icons.tsx` are **purely cosmetic** — they render an icon next to a project/creator's stated platform; they do not represent any live connection, authorization, or data feed. CoinMarketCap and Binance Square are not in this union at all today.
- All engagement numbers in the app (`audienceSize`, `engagementRate`, `avgReach`, `impressions`, `clicks`, `walletActions`, etc.) are static numbers typed directly into `src/data/creators.ts` and `src/data/tracking.ts`. **None of it is measured, estimated, or derived from any API** — it exists purely to make the UI look populated. This must not be shown to, or described to, the client as real analytics.

## 6. Referrals & commissions

**⛔ Entirely missing.** No referral code, no referral relationship, no commission calculation, and no configurable-percentage mechanism exists anywhere in the types, data, or services layer.

## 7. Wallets & payments

**⛔ Entirely missing**, with one caveat worth flagging precisely: `CampaignCreatorPerformance.payout` (`src/types/campaign.ts`) and `Creator.ratePerPost` / `Project.ratePerPost` (`src/types/project.ts`, `src/types/creator.ts`) are **plain display numbers in mock data**. They are not computed, not tied to any ledger, not connected to any wallet, and do not represent money that moves anywhere. There is no wallet-address field on the `Creator` type, no wallet-connect UI, and no BEP20/chain-specific logic of any kind.

## 8. Impact Cards

**⛔ Missing.** No card-generation UI, no shareable-link mechanism, no concept of "what's safe to expose publicly vs. privately" encoded anywhere (this will need to be designed fresh — see `DATA_MODEL.md` and `SECURITY_AND_PRIVACY.md`).

## 9. Support

**⛔ Missing.** No Telegram bot reference, no support contact form beyond the general brand/creator enquiry form, no official email addresses anywhere in the codebase (correctly — per instructions, none should be invented).

## 10. Cross-cutting technical inventory

### Routes today (`src/app/router/index.tsx`)

```
/                     → HomePage (all homepage sections)
/projects             → ProjectsPage
/projects/:slug       → ProjectDetailsPage
/creators             → CreatorsPage
/creators/:slug       → CreatorDetailsPage
/tracking             → TrackingPage
/start-campaign       → StartCampaignPage
*                     → NotFoundPage
```

All public, all unauthenticated, all client-side rendered via `React.lazy` + `Suspense`, all wrapped in a single `RootLayout` (Navbar + `<Outlet/>` + Footer + Sonner `<Toaster/>` + `ScrollManager`).

### Reusable components available to build on

- **Primitives** (`src/components/ui/`): `Button`, `Card`, `Badge`, `Input`, `Textarea`, `Label`, `Select`, `Tabs`, `Accordion`, `Dialog`, `DropdownMenu`, `Avatar`, `Tooltip`, `Skeleton`, `Progress`. Hand-built on Radix primitives + `cva` + `cn()`, shadcn/ui-style. All already theme-aware (light/dark, see below).
- **Shared** (`src/components/shared/`): `Container`, `SectionHeading` (now supports a `fullWidth` variant), `EntityAvatar` (initials-on-gradient, no external image dependency), `EmptyState`, `PageLoader`, `Footer`, `ThemeToggle`.
- **Feature components worth reusing in the new portals**: `CreatorRow` (leaderboard/table row), `ProjectCard`, `PerformanceAreaChart` (Recharts, fully theme-aware via CSS variables), `StatTile`, `CreatorPerformanceTable`, `ApprovalHistory` (display shell — would need a real mutation layer behind it), `PricingCard`, `FaqAccordion`.

### Data structures today (`src/types/`)

`Project`, `Creator`, `CampaignOverview` (+ `PerformanceDataPoint`, `CampaignCreatorPerformance`, `ApprovalHistoryEntry`, `DeliverableStatus`), `PricingPlan`, `FaqItem`. All are flat, denormalized, UI-shaped interfaces with **no id-reference relationships, no user/role concept, and no notion of ownership** (nothing says "this campaign belongs to this brand" or "this creator record belongs to this logged-in user"). See `DATA_MODEL.md` for the proposed relational shape.

### Services today (`src/services/`)

`projectsService`, `creatorsService`, `trackingService`, `pricingService`, `faqService`, `applicationsService`, `campaignIntakeService`. Every one of them wraps a static in-memory array from `src/data/` with an artificial `setTimeout` (`simulateLatency()` in `src/services/async.ts`) to make loading states feel real. **None of them call a network, read/write persistent storage, or enforce any access control.** This is a deliberately-built seam (per the original project's "backend readiness" design) — the function signatures are the right shape to later point at real HTTP calls, but today they are 100% mock.

### Theming & design system

- Light + dark themes are **✅ implemented and working** (`src/styles/globals.css`, `:root` = light tokens, `.dark` = dark tokens, toggled via `src/app/providers/theme-provider.tsx` + `src/components/shared/theme-toggle.tsx`, persisted to `localStorage`). **`CLAUDE.md`'s current text claiming "Dark theme only; no light-mode toggle exists" is stale and is corrected as part of this audit.**
- Typography: Manrope for headings, Inter for body/UI, both loaded via Google Fonts `<link>` in `index.html`.
- No `tailwind.config.js` — Tailwind v4 is configured entirely through `@tailwindcss/vite` + CSS (`@theme inline` block). This matters for the expansion: any new design tokens must go through `globals.css`, not a JS config file.

### What is explicitly out of scope today (confirmed by inspection, not assumption)

No database, no backend server, no API routes, no authentication library, no session/cookie handling, no environment variable usage for secrets, no payment SDK, no wallet SDK (no `ethers`/`viem`/`wagmi`/WalletConnect or similar in `package.json`), no analytics SDK, no server-side rendering. `package.json` dependencies are exactly: React 19, React Router 7, Tailwind v4, Radix primitives, Framer Motion, Recharts, React Hook Form + Zod + `@hookform/resolvers`, Sonner, `class-variance-authority`, `clsx`/`tailwind-merge`. Nothing beyond that is installed.
