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

This phase is frontend-only: every interaction uses mock data and local/browser state
(`localStorage` for shortlists, in-memory service calls for everything else). There is no real
backend, database, auth, payment, or blockchain integration — see "Backend readiness" below for
how the service layer is structured to make adding one later straightforward.

## Commands

```bash
npm install        # install dependencies
npm run dev         # start the Vite dev server (http://localhost:5173)
npm run build        # tsc -b (typecheck) then vite build to dist/
npm run typecheck     # tsc -b --noEmit, no bundling
npm run lint         # eslint .
npm run preview      # serve the production build locally
```

There is no test runner configured in this project — don't assume one when asked to "run tests".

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

### Feature-oriented structure

```
src/
  app/            router, layouts (RootLayout, ScrollManager), no business logic lives here
  components/
    ui/           hand-built shadcn-style primitives (button, card, dialog, select, tabs, ...)
    shared/       cross-feature building blocks (Container, SectionHeading, EntityAvatar, EmptyState, Footer, PageLoader)
    navigation/   Navbar, MobileNav
    sections/     homepage-only section components (one file per HOME_SECTIONS entry)
  features/
    projects/     ProjectCard, filters, application dialog + its Zod schema, useProjects hook
    creators/     CreatorRow, useShortlist (localStorage), useCreators hook
    campaigns/    brand/creator intake forms + Zod schemas
    tracking/     PerformanceAreaChart (Recharts), StatTile, CreatorPerformanceTable, ApprovalHistory
    pricing/      PricingCard
    faq/          FaqAccordion
  pages/          one file per route, composed from features/sections — kept thin
  data/           static mock datasets (projects, creators, tracking, pricing, faq, stats)
  services/       async "repository" functions wrapping data/ (see below)
  types/          shared domain interfaces (Project, Creator, CampaignOverview, PricingPlan, FaqItem)
  hooks/          cross-cutting hooks (use-section-nav, use-active-section, use-local-storage, ...)
  constants/      routes, sections, navigation, platform→icon map, status→badge-variant maps
  utils/          cn (clsx+tailwind-merge), format (numbers/dates), scroll, color (avatar gradients)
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

### Design system

All design tokens live in `src/styles/globals.css` as CSS variables mapped through Tailwind v4's
`@theme inline` block (colors, radii, fonts, keyframes) — there is no `tailwind.config.js`
(Tailwind v4 is configured via the `@tailwindcss/vite` plugin + CSS, not a JS config file). Dark
theme only; no light-mode toggle exists.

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

- No automated test suite is set up.
- Browser-level UI verification (console errors, visual rendering, click-through nav flows) could
  not be completed in this sandboxed environment — Playwright's Chromium download stalled with no
  network route to its CDN. Verification here is: clean `tsc -b`, clean `vite build`, clean
  `eslint` (one harmless `react-refresh/only-export-components` warning in `button.tsx` from
  co-exporting `buttonVariants`, which is the standard shadcn/ui pattern), and an HTTP smoke test
  confirming the dev server serves all routes. Open `npm run dev` in an actual browser before
  sign-off to confirm interactive behavior (nav scrolling, forms, shortlisting, charts).
