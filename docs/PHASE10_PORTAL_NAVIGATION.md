# Shared Portal Sidebar & Navigation UX (Phase 10)

Status: **implemented and tested**, not a proposal. A shared layout/navigation rebuild across all
three authenticated portals (Creator, Brand, Admin) — one implementation, not three, reused
identically by every role.

## 1. Inspection findings (before any change)

The three portals already shared one layout (`AppLayout`) and one sidebar (`PortalSidebar`), driven
by one nav-data constant (`PORTAL_NAV_ITEMS`) — there was no "three independent implementations"
problem to fix. What the inspection found instead:

- **No independent scrolling anywhere.** `PortalSidebar` was `hidden w-64 ... lg:flex` with no
  height constraint of its own, and `AppLayout`'s outer container was `min-h-dvh` (grows with
  content) rather than `h-dvh` (fixed to viewport) — the whole document scrolled as one unit, with
  the sidebar scrolling away right along with the main content.
- **No mobile drawer at all.** The only "mobile nav" was a horizontal, auto-scrolling pill-list of
  every nav item crammed into the header (`overflow-x-auto`, `lg:hidden`) — not a collapsible
  drawer, no Escape handling, no scroll lock, and with Admin's 13 items it was unusable clutter on
  a phone-width screen.
- **Nav was a flat, ungrouped list.** 8 items for Creator, 4 for Brand, 13 for Admin — all
  rendered as one undifferentiated column, with no way to scan Admin's larger set at a glance.
- **Email was permanently visible in the header**, on every screen size, for every role — never
  specifically called out as a problem anywhere in this codebase's own docs, but a plain
  requirement gap once named.
- **No account/profile menu existed** — logout was a bare button in the header; there was no
  single place identity + account actions lived.

## 2. Layout: independently-scrolling regions, not `position: fixed`

`AppLayout`'s outer container is now a non-scrolling `h-dvh overflow-hidden` flex row with exactly
two children that scroll independently via their own `overflow-y-auto`: `PortalSidebar`'s nav list,
and `<main>`. This is **not** achieved with `position: fixed` on the sidebar — deliberately, per
the task's own warning against applying it without examining the existing layout first. A flex
row where each child manages its own overflow produces the identical "sidebar never moves" result
without `position: fixed`'s usual footguns in this codebase (manually reserving a `margin-left` on
the content column to avoid it sliding underneath, z-index stacking against the main content's own
modals/dialogs, resize math). `PortalSidebar` itself is three stacked regions — header/logo
(`shrink-0`), nav (`flex-1 overflow-y-auto`), account section (`shrink-0`) — so only the middle one
ever scrolls, confirmed in browser QA by scrolling the nav to the bottom and checking the logo's
and account section's bounding boxes are pixel-identical before and after.

A new `.thin-scrollbar` utility (`src/styles/globals.css`) gives both scrolling regions a narrow,
theme-colored scrollbar (`scrollbar-width: thin` + a themed `::-webkit-scrollbar-thumb` using the
existing `--border`/`--muted-foreground` tokens) that's only visible when the region actually
overflows — native `overflow-y: auto` behavior, not a fake always-on bar.

## 3. Responsive behavior

- **Desktop (`lg:` / 1024px and up):** `PortalSidebar` renders, `PortalMobileDrawer` doesn't.
- **Tablet (down to 768px) and mobile:** both share the exact same drawer-based pattern — there's
  no separate "tablet mode" (e.g. an icon-only collapsed rail). A drawer that's closed by default
  and only an overlay when open trivially avoids "overlapping the content area" at any width below
  the desktop breakpoint, and confirmed in browser QA to have no horizontal overflow and a usable,
  readable nav at 768px specifically.
- **Mobile drawer** (`PortalMobileDrawer`) is built on `@radix-ui/react-dialog`'s raw primitive —
  the same one the public site's `MobileNav` already uses — which provides two requirements for
  free rather than hand-rolled: **Escape-to-close** (Radix's own default `Dialog` behavior) and
  **background-scroll-lock** while open (Radix sets `data-scroll-locked` on `<body>` and locks its
  computed `overflow` internally, confirmed directly in browser QA, not assumed). Selecting any
  nav item closes the drawer via a shared `onNavigate` callback.
- No horizontal overflow was introduced at any tested width (1440, 1280, 768, 390px) — verified in
  browser QA via `document.documentElement.scrollWidth <= window.innerWidth`, not just visually.

## 4. Navigation organization

`src/constants/app-navigation.ts` now exports `PORTAL_NAV_GROUPS: Record<Role, PortalNavGroup[]>`
— a labeled section is `{ label: string | null, items: PortalNavItem[] }`; `label: null` is
reserved for the one ungrouped "Overview" item that always sits pinned above every labeled group.
`PORTAL_NAV_ITEMS` (the pre-existing flat export other code and tests already depended on) is now
*derived* from `PORTAL_NAV_GROUPS` by flattening — one source of truth, confirmed by a dedicated
test that flattening always reproduces the same path list, so the two can never silently drift
apart.

| Role | Groups (in order) |
|---|---|
| Creator | *(Overview)* → Campaigns → Earnings *(Earnings, Referrals, Wallet)* → Profile *(Profile, Analytics, Impact Card)* |
| Brand | *(Overview)* → Campaigns → Billing → Account *(Profile)* |
| Admin | *(Overview)* → People *(Creators, Brands)* → Campaigns *(Campaigns, Submissions, Social statistics)* → Financial Management *(Referrals, Payouts, Billing)* → Content & Support *(Success stories, Support)* → System *(Audit log, Account)* |

> **Post-Phase-10 update:** the Admin `Content & Support` group (`Success stories`, `Support`)
> shown above was later removed outright — both pages were confirmed-unbuilt placeholders with no
> backing API, Prisma model, or dependency anywhere else in the app. The table above is kept as
> the as-shipped historical record of this phase; it no longer matches the current nav, which goes
> straight from `Financial Management` to `System`. See `CLAUDE.md`'s "Authenticated app shell"
> section for current state.

No route was added, removed, or made accessible to a role that couldn't already reach it — every
grouping is a *display* reorganization of the exact same `APP_ROUTES` entries each role already
had. **Collapsible groups were deliberately not built.** The task's own instructions permit this
("use collapsible groups only if they genuinely improve usability") — Admin, the largest set, is
still only 2-3 items per group; a static labeled section with spacing already makes it scannable,
and the one place a bigger set could overflow a short viewport (Admin at 1280×720) is already
solved by the sidebar's own independent scroll, not by hiding items behind a toggle. This also
means there's no group-expansion state to persist, avoiding exactly the "unnecessary persistence
complexity" the task warned against.

**Active-route highlighting** is unchanged at the mechanism level — `NavLink`'s own `isActive`,
with `end` set only on the root "Overview" item — which already does prefix matching for every
other item, so a nested route (`/app/admin/campaigns/:id/edit`) correctly keeps "Campaigns"
highlighted. Verified in browser QA for both a client-side navigation *and* a full page
reload/direct URL hit, since React Router resolves the active state from the current location on
both.

`PortalNavList` (`src/components/navigation/portal-nav-list.tsx`) is the one implementation
rendering this grouped data — used verbatim by both `PortalSidebar` and `PortalMobileDrawer`, so
there is exactly one place "what the nav looks like and how active-highlighting works" is defined.

## 5. Account identity and email placement

- `Session` (`src/types/auth.ts`) gained a `name: string | null` field — **no backend change was
  needed or made**: `GET /api/auth/me` already returned the full `creatorProfile`/`brandProfile`
  (including `displayName`/`companyName`) in its `profile` field; the frontend's own `toSession()`
  (`src/services/auth.service.ts`) simply wasn't reading it before. `name` is `null` for Admin (no
  profile exists at all) or any account genuinely missing one — never fabricated.
- `AccountMenu` (`src/components/shared/account-menu.tsx`) is the one place the authenticated
  email is shown in the portal shell. Its trigger — an `EntityAvatar` (initials-on-gradient,
  already an existing shared component, reused as-is) + name — falls back to a **role label**
  ("Admin account," "Brand account," "Creator account") when there's no profile name, **never the
  raw email**. This was caught as a real bug during browser QA, not assumed correct: the first
  implementation fell back straight to `session.email` on the always-visible trigger, which for
  Admin specifically (the one role with no profile name) put the email back in permanent view —
  exactly the problem being fixed. Fixed before this phase's QA was reported clean.
- Opening the dropdown reveals the email, a link to `PORTAL_ACCOUNT_ROUTE[role]` (Profile for
  Creator/Brand, Account for Admin — wherever each role's existing password-change UI already
  lives; no new page was built), and Log out. Used identically by `PortalSidebar`'s pinned bottom
  section and `PortalMobileDrawer`'s equivalent, so mobile has full parity, not a stripped-down
  version.

## 6. Shared architecture

No new per-role layout exists. `PortalSidebar`, `PortalMobileDrawer`, `PortalNavList`, and
`AccountMenu` are each a single component parameterized by `role`/`session`, imported identically
by all three `/app/{creator,brand,admin}` branches via the existing `AppLayout`/`RouteGuard`
structure — unchanged, not refactored. No authentication, role-check, or route-guard logic was
touched.

## 7. Tests

- `src/constants/app-navigation.test.ts` (rewritten): confirms `PORTAL_NAV_ITEMS` still contains
  every pre-existing route for each role (same sets, intentionally regrouped order — documented,
  not silently changed), confirms `PORTAL_NAV_GROUPS` always flattens back to exactly
  `PORTAL_NAV_ITEMS` (no drift), confirms every group starts with ungrouped Overview, and confirms
  `PORTAL_ACCOUNT_ROUTE` always points at a route that genuinely exists in that role's own nav.
- `src/components/navigation/portal-sidebar.test.tsx` (new): grouped section labels render;
  active-route highlighting is correct both on an exact root match and on a nested route.
- `src/components/navigation/portal-mobile-drawer.test.tsx` (new): renders nav + account menu
  when open; closes on the close button; closes on Escape; closes and navigates when a nav item
  is clicked.
- `src/components/shared/account-menu.test.tsx` (new): shows the profile name (not email) on the
  trigger; falls back to a role label — never the raw email — when no name exists; reveals the
  email only once the menu is opened, alongside a profile link and logout; the profile link
  navigates to the correct role-specific route; logout is actually invoked; Admin specifically
  shows "Account settings" rather than "View profile."
- Two pre-existing test files (`auth-provider.test.tsx`, `route-guard.test.tsx`) needed a
  one-line-per-mock update to add the new required `name` field to their literal `Session` mocks —
  a mechanical fix to match the new real type, not a weakening of what either test verifies.

Full regression after this phase: backend 373/373 (untouched — no backend file was changed),
frontend 95/95, clean `tsc -b` both projects, clean `eslint` both projects (pre-existing warnings
only), clean production `vite build`.

## 8. Real browser QA (Playwright, headless Chromium, all three roles)

58/58 checks passed across Creator, Brand, and Admin at four viewports (1440×900, 1280×720,
768×1024, 390×844), against freshly-created real accounts (not mocked):

- Sidebar's bounding box is pixel-identical before and after scrolling `<main>` — confirmed via
  real coordinates, not just visual inspection.
- At 1280×720, Admin's nav genuinely overflows (confirmed via `scrollHeight > clientHeight`) and
  scrolling it leaves the logo/header and account section's bounding boxes unchanged — the
  independent-scroll claim verified with real measurements, not assumed from the CSS alone.
  Creator's and Brand's smaller nav sets don't overflow even at the shortest tested viewport,
  which is itself confirmation the layout degrades gracefully rather than needing to overflow to
  "work."
- Active-route highlighting confirmed correct after both a client-side nav click and a full
  page `goto()` on the same URL (the "direct URL navigation" case).
- Account menu: email absent from the page before opening it, present once opened, for every role.
- Logout: confirmed to actually redirect to `/login`, for every role.
- Mobile drawer: opens, shows the full grouped nav + account menu, closes on its own close button,
  closes on Escape, closes and navigates on a nav-item click, and the background is genuinely
  scroll-locked while open (`document.body`'s `data-scroll-locked` attribute and computed
  `overflow: hidden`, read directly from the live page, not inferred).
- Tablet (768px): drawer pattern, no docked sidebar, no overlap, no horizontal overflow.
- Zero horizontal overflow at any of the four tested widths, for any of the three roles.
- No unexpected console errors or failed requests — the only noise present (periodic 401s from
  unauthenticated polling before login, and Google Identity Services script-load failures) is the
  same pre-existing sandbox limitation already documented elsewhere in this project (no outbound
  network route to Google's CDN in this environment) — unrelated to this phase.

Screenshots are saved under the session's scratchpad at
`scratchpad/screenshots/nav-qa/{role}-{state}.png` for every role × viewport combination and every
interactive state (account menu open, nav scrolled, mobile drawer open, etc.) — not committed to
the repository, purely QA evidence for this phase's own verification.

## 9. Known limitations / deliberate scope boundaries

- No new "tablet-specific" layout (e.g. an icon-only collapsed rail) was built — tablet shares the
  mobile drawer pattern down to 768px, which was verified usable and non-overlapping rather than
  assumed adequate.
- Collapsible nav groups were not implemented (see §4) — a deliberate choice, not an oversight,
  made because the task's own instructions permit skipping them when they wouldn't genuinely help,
  and none of the three roles' item counts justified the added complexity.
- No backend or database change was made or was necessary — this phase is entirely frontend
  layout/navigation/display logic, including the `name` field, which only required reading data
  the backend already returned.
