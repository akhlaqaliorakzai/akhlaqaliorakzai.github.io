# Creator League V1 — Comprehensive Manual End-to-End Test Plan

**Status: this is a test PLAN, not a test execution report.** Every test case below is marked
`NOT TESTED`. No case has been executed as part of producing this document. All facts cited
(routes, button text, field labels, validation rules, current defect status) were verified
against the actual source code on `backup/pre-sync-full-state-2026-12-25` (commit `d93589c`),
not assumed or invented. Where a behavior could not be confidently confirmed, it is explicitly
marked as an **open question** rather than presented as fact.

---

## A. Document Overview

### Purpose and scope
This document gives a human tester — including someone with no prior familiarity with the
codebase — everything needed to manually verify Creator League V1 through the browser: every
portal, every role, every cross-portal business workflow, every permission boundary, every
validation rule, and the user-facing behavior behind each one.

### Application architecture, at a high level
Creator League V1 is a two-part application: a Vite/React frontend (`src/`) and an
Express/TypeScript/PostgreSQL/Prisma backend (`backend/`), connected over a session-cookie-based
API (not JWT — sessions live in Postgres via `connect-pg-simple`, so deactivating an account takes
effect immediately on the next request). The frontend has two route trees: a **public,
single-page-plus-a-few-routes marketing site** (`/`, `/start-campaign`, `/tracking`, `/login`,
`/join`, `/accept-invite/:token`) and an **authenticated portal shell** (`/app/*`), itself split
into three role-guarded branches — Creator, Brand, Admin — sharing one layout component
(`AppLayout`) but with completely separate navigation, pages, and permissions per role.

### The four application areas
1. **Public** — anonymous marketing site, lead-capture form, login/registration/invitation entry
   points. No real campaign or creator data is ever shown publicly.
2. **Creator Portal** (`/app/creator/*`) — campaign discovery, applications, deliverables,
   earnings, referrals, wallet, profile, analytics, notifications.
3. **Brand Portal** (`/app/brand/*`) — campaign drafting and review submission, viewing
   forwarded creator submissions, billing/invoices, payment evidence upload.
4. **Admin Portal** (`/app/admin/*`) — the operational control center: every account, campaign,
   application, submission, inquiry, invoice, payment, referral, and audit-log entry in the
   system passes through here.

### Testing objectives
- Confirm every documented feature actually behaves as implemented, not as assumed.
- Confirm business-critical rules (campaign activation approval, participant limits, payment
  verification, application uniqueness) hold up under both normal and adversarial manual use.
- Confirm tenant isolation (Brand-to-Brand, Creator-to-Creator) holds at the browser level, not
  just in automated API tests.
- Confirm forms, loading states, error states, and confirmation dialogs behave consistently and
  safely.
- Confirm the previously-fixed defects (campaign approval guard, participant-limit concurrency,
  admin payment confirmation dialogs, creator application acknowledgment race) remain fixed.

### What manual testing covers that automated tests may not
The existing automated suites (1,125 Vitest unit/component tests, 144 Playwright browser tests,
493 backend Supertest tests as of their last recorded run) are extensive, but they cannot
exercise: real cross-device/cross-browser rendering quirks, subjective usability and visual
polish, genuinely unscripted exploratory input (a tester typing something no automated test
anticipated), real keyboard-only and screen-reader-adjacent navigation, or the simple fact of a
human looking at a screen and noticing something looks wrong even though every assertion passed.
This plan is designed to use manual testing where it adds real value, and to say so plainly where
a check is better left to the existing automated suite (noted per test case).

### Out-of-scope items
- Load testing, performance benchmarking, and true concurrency testing (two simultaneous
  requests racing) — the participant-limit *fix* is verified by reading the backend code
  directly (§L, REG-002); a human cannot manually click two browsers at the exact same
  millisecond, so this plan verifies the *visible* limit behavior only.
- Penetration testing or any adversarial security assessment beyond what a browser and its
  developer tools can observe (§I states this explicitly again at its own top).
- Real payments, real bank transfers, real blockchain transactions — none exist in this
  application by design (see REG-xxx and BRD/ADM billing sections for why).
- Email, SMS, or any outbound notification channel — none exists; in-app notifications only.
- Anything requiring a real `GOOGLE_CLIENT_ID` or `YOUTUBE_API_KEY` to be configured — this plan
  assumes the standard local/E2E setup, where both are unset and the corresponding features
  correctly report themselves as unavailable rather than attempting a real external call.

### Known limitations and dependencies
- No self-serve or admin-assisted password reset exists yet (`docs/OPEN_CLIENT_QUESTIONS.md`
  §27) — if a tester locks themselves out, recovery requires direct database access, which is
  outside this plan's scope.
- A creator whose application to a campaign is rejected or withdrawn can never re-apply to that
  same campaign (global, status-independent uniqueness constraint) — this is confirmed, current,
  deliberate V1 behavior, not a bug (see CRE-xxx).
- The public `/creators` and `/projects` directories were deliberately removed and now redirect
  to illustrative homepage sections — there is no real, populated public listing of creators or
  campaigns anywhere in this application (see PUB-xxx).
- `ParticipantStatus.COMPLETED` exists as a defined status/badge but no code path in the current
  implementation ever sets it — a tester should not expect to naturally encounter this state, and
  its absence is not a defect to report.

---

## B. Test Environment and Preparation

### Startup commands (verified against actual `package.json` scripts)

**Frontend** (run from repo root):
```
npm install          # once, or after a dependency change
npm run dev           # starts Vite dev server
```
**Backend** (run from `backend/`):
```
npm install
npm run dev           # dotenv -e .env -- tsx watch src/server.ts
```
Other useful root scripts: `npm run build`, `npm run typecheck`, `npm run lint`, `npm run test`
(Vitest, one-shot), `npm run test:e2e` (Playwright), `npm run test:e2e:headed` (same, with a
visible browser — useful for a human watching), `npm run test:e2e:ui` (Playwright's interactive
UI mode), `npm run test:e2e:report` (opens the last HTML report).

### Ports and local URLs
| Environment | Frontend | Backend |
|---|---|---|
| Normal local dev | `http://localhost:5173` (Vite default) | `http://localhost:4000` (backend's own default `PORT`) |
| Dedicated E2E environment | `http://localhost:5174` | `http://localhost:4100` |

**Recommendation: use the dedicated E2E environment for this manual test plan, not the normal
dev environment.** It is isolated, pre-seeded with known test accounts, and backed by its own
database — manual testing cannot accidentally disturb the normal local dev database or any other
developer's work this way.

### E2E database and environment configuration
- Database name: **`creator_league_e2e_test`** (confirmed in `e2e/README.md`).
- Configured via `backend/.env.e2e` — a git-ignored file, never committed, holding its own
  `DATABASE_URL`, `SESSION_SECRET`, `CSRF_SECRET`, and five identity passwords, all independent
  of the normal dev/test environment files.
- `e2e/README.md` (already in the repository) documents the exact setup steps, including the
  explicit instruction to use only `prisma migrate deploy` for this database — **never
  `prisma migrate reset`.**
- Evidence/file uploads made during manual testing in this environment land in
  `backend/.e2e-runtime/storage/payment-evidence/`, fully isolated from the normal
  `backend/storage/payment-evidence/` directory used by regular local dev.

### Test accounts and roles
Five seeded identities exist, all under the `@creatorleague-e2e.test` domain:

| Role | Email |
|---|---|
| Admin | `admin@creatorleague-e2e.test` |
| Brand A | `brand-a@creatorleague-e2e.test` |
| Brand B | `brand-b@creatorleague-e2e.test` |
| Creator A | `creator-a@creatorleague-e2e.test` |
| Creator B | `creator-b@creatorleague-e2e.test` |

**Do not print, paste, or commit any of these accounts' real passwords anywhere, including into
this document, a bug report, or a screenshot's visible browser chrome (e.g., a password manager
autofill dropdown).** Passwords live only in the locally-configured `backend/.env.e2e` file as
`E2E_ADMIN_PASSWORD` / `E2E_BRAND_A_PASSWORD` / `E2E_BRAND_B_PASSWORD` /
`E2E_CREATOR_A_PASSWORD` / `E2E_CREATOR_B_PASSWORD`. To confirm a variable is *set* without
revealing its value, a tester with file access can run (from `backend/`):
`grep -oE '^[A-Za-z0-9_]+=' .env.e2e` — this lists variable *names* only. If this file does not
exist locally yet, it must be created by whoever has authority to configure the E2E environment,
following `e2e/README.md`; this test-plan document does not create it, invent a password, or
retrieve one from anywhere else.

### How to sign in as each role
1. Navigate to `http://localhost:5174/login`.
2. Enter the role's email and its real (locally-configured) password.
3. Click **"Sign in"**.
4. You land on that role's own portal root (`/app/creator`, `/app/brand`, or `/app/admin`).

Brand accounts cannot self-register — they exist only via Admin-issued invitation acceptance
(covered in BRD-xxx and XPT-002). Creator accounts can self-register via `/join`, but for this
plan, prefer the pre-seeded Creator A / Creator B accounts so test data stays predictable and
comparable across repeated runs.

### Browser and viewport recommendations
Use a current desktop Chromium-based browser (Chrome or Edge) for the primary pass — this matches
the project's own Playwright configuration (`chromium` only, viewport `1440×900`). For the
responsive/UI section (§K), use the browser's built-in device-emulation/responsive-design mode
rather than physical devices, to hit the exact viewport matrix consistently.

### Screenshots and defect recording
See §M for the full naming convention and reproduction template. In short: name screenshots
`<TEST-ID>_<short-description>_<YYYYMMDD>.png` and store them alongside this plan's execution
records (not committed into the application source tree).

### Avoiding damage to the wrong database
- **Never** point the frontend at the normal dev backend (`:4000`) while following this plan —
  always confirm the browser's address bar / network tab shows the backend answering on `:4100`
  for anything this plan calls "E2E environment."
- **Never** run `prisma migrate reset` against any database for the purposes of this plan.
- **Never** run the backend's own Supertest suite (`npm test` inside `backend/`) against the E2E
  database — it has destructive table-wiping cleanup and is scoped to its own separate
  `.env.test` database by a hard startup guard. This plan does not require running it at all.

### Avoiding real payments, external messages, or external API costs
- No real bank transfer, blockchain transaction, or payment gateway exists anywhere in this
  application — see REG-xxx and the Financial sections of BRD/ADM for the evidence.
- Leave `GOOGLE_CLIENT_ID` and `YOUTUBE_API_KEY` unset in the E2E environment (the standard,
  already-documented configuration) so this plan never triggers a real external API call to
  Google or YouTube. Every Google/YouTube-dependent feature is designed to degrade to a clearly
  labeled "not configured"/self-reported state when these are unset — this plan tests that
  degraded state, not a real integration.

### Creating accounts or records for this plan
This plan uses only the five pre-seeded accounts and whatever records a tester creates *through
the normal application UI* while executing a test case (e.g., a campaign draft, an invoice, a
wallet). It does not require, and this documentation task did not perform, any direct database
insert, seed-script run, or account creation beyond what already exists.

---

## C. Test Case Format

Every test case in this document follows this structure:

```
#### <ID> — <short title>
- **Module:** <Portal/area> / <Feature>
- **Priority:** Critical | High | Medium | Low
- **Type:** Positive | Negative | Boundary | Security | Usability | Visual
- **Preconditions:** <state required before starting>
- **Account/Role:** <which seeded account, or Anonymous>
- **Steps:**
  1. ...
  2. ...
- **Expected Result:**
  - ...
- **Actual Result:** _(blank — fill in during execution)_
- **Status:** NOT TESTED
- **Evidence:** _(blank — screenshot/reference during execution)_
- **Defect Ref/Notes:** _(blank — fill in during execution)_
```

Status values used throughout: **NOT TESTED** (default, every case starts here) · **PASS** ·
**FAIL** · **BLOCKED** (could not be executed, e.g. a precondition couldn't be met) · **NOT
APPLICABLE** (the scenario doesn't apply in the current environment, e.g. a Google-sign-in case
when `GOOGLE_CLIENT_ID` is unset).

ID prefixes: **PUB** (Public Website) · **CRE** (Creator Portal) · **BRD** (Brand Portal) · **ADM**
(Admin Portal) · **XPT** (cross-portal workflow) · **SEC** (security/isolation) · **REL** (forms,
reliability, error handling) · **UI** (visual/responsive/accessibility) · **REG** (regression).

---

## D. Public Website Test Cases

#### PUB-001 — Homepage loads with all sections in correct order
- **Module:** Public / Homepage
- **Priority:** Critical | **Type:** Positive
- **Preconditions:** None
- **Account/Role:** Anonymous
- **Steps:**
  1. Navigate to `/`.
  2. Scroll from top to bottom, noting each section as it appears.
- **Expected Result:**
  - Sections appear in exactly this order: Hero → Projects → Brands → Creators → How It Works →
    Campaign Performance → Benefits → Pricing → FAQ → Final CTA.
  - No console errors appear in devtools.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-002 — Hero section content and CTAs
- **Module:** Public / Homepage — Hero
- **Priority:** High | **Type:** Positive
- **Steps:**
  1. On the homepage, inspect the Hero section.
  2. Click **"Start a campaign"**.
  3. Return to `/`, click **"Explore projects"**.
- **Expected Result:**
  - Badge reads "Built for Web3 brands & creators"; H1 reads "Run creator campaigns without the
    spreadsheet chaos" (styling may emphasize part of it).
  - "Start a campaign" navigates to `/start-campaign`.
  - "Explore projects" scrolls smoothly (or instantly, if reduced-motion is set — see UI-xxx) to
    the Projects section on the same page, without a full page reload.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-003 — Projects section shows no fabricated listings
- **Module:** Public / Homepage — Projects
- **Priority:** Critical | **Type:** Negative
- **Steps:**
  1. Scroll to or navigate to the Projects section (`#projects`).
  2. Read all visible content.
- **Expected Result:**
  - Content describes the *process* only ("Submit a brief", "We scope the campaign", "Listings
    appear once approved" with explicit text that public listings "show up here as they're
    published — not before").
  - No actual campaign listing, fake company name, or fabricated metric appears anywhere in this
    section.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-004 — Brands section and CTA
- **Module:** Public / Homepage — Brands
- **Priority:** Medium | **Type:** Positive
- **Steps:**
  1. Scroll to the Brands section (`#brands`).
  2. Click **"Start a Campaign"** within this section.
- **Expected Result:**
  - A 4-step journey is shown, ending in language that conditions brand content review on it
    being "turned on" for that campaign (not guaranteed for every campaign).
  - Button navigates to `/start-campaign`.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-005 — Creators section shows no fabricated directory
- **Module:** Public / Homepage — Creators
- **Priority:** Critical | **Type:** Negative
- **Steps:**
  1. Scroll to the Creators section (`#creators`).
  2. Click **"Join as a Creator"**.
- **Expected Result:**
  - Content describes "Create your profile" / "Get reviewed" ("Our team reviews new profiles
    before they're eligible for campaigns") / "Build a real track record" — no actual creator
    names, avatars, or follower counts presented as real.
  - Button navigates to `/join`.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-006 — How It Works section
- **Module:** Public / Homepage | **Priority:** Low | **Type:** Positive
- **Steps:** 1. Scroll to "How It Works" (`#how-it-works`).
- **Expected Result:** 4 numbered steps shown: Share your brief → Pick your lineup → Approve the
  content → Track payment. Title reads "From brief to payout in four moves".
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-007 — Campaign Performance (Tracking preview) section is honest about scope
- **Module:** Public / Homepage — Tracking preview | **Priority:** Critical | **Type:** Negative
- **Steps:**
  1. Scroll to the Campaign Performance section (`#campaign-performance`).
  2. Read all content, including the YouTube-vs-other-platforms line.
  3. Click **"Learn more about tracking"**.
- **Expected Result:**
  - Explicitly states "There's no public, campaign-wide live dashboard yet."
  - States YouTube stats "sync directly"; other platforms are "self-reported and reviewed by our
    team" — this distinction must be present, not blurred.
  - Button navigates to `/tracking`.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-008 — Benefits section
- **Module:** Public / Homepage | **Priority:** Low | **Type:** Positive
- **Steps:** 1. Scroll to Benefits (`#benefits`).
- **Expected Result:** Two cards, "For brands" and "For creators", each with 4 bullet points; the
  creator card mentions "officially verified YouTube stats" specifically (not a blanket claim
  that all platforms are verified).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-009 — Pricing section makes no unsupported commitment
- **Module:** Public / Homepage — Pricing | **Priority:** Critical | **Type:** Negative
- **Steps:**
  1. Scroll to Pricing (`#pricing`).
  2. Read all visible text carefully.
  3. Click **"Discuss Your Campaign"**.
- **Expected Result:**
  - No price, percentage, tier name, or commission figure appears anywhere in this section.
  - Text only invites the visitor to submit a campaign inquiry.
  - Button navigates to `/start-campaign`.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-010 — FAQ section category filters
- **Module:** Public / Homepage — FAQ | **Priority:** Medium | **Type:** Positive
- **Steps:**
  1. Scroll to FAQ (`#faq`).
  2. Click each category tab in turn: All, Creators, Brands, Payments, Platform.
  3. Expand at least 2 accordion items per category.
- **Expected Result:** Each tab filters the visible FAQ items to that category (or shows all, for
  "All"); accordion items expand/collapse independently without navigating away.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-011 — Final CTA section
- **Module:** Public / Homepage | **Priority:** Low | **Type:** Positive
- **Steps:** 1. Scroll to the bottom section (`#start-campaign`). 2. Click **"Start a campaign"**.
- **Expected Result:** H2 reads "Tell us what you're building"; button navigates to
  `/start-campaign`.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-012 — Navbar section-scroll links (desktop)
- **Module:** Public / Navigation | **Priority:** High | **Type:** Positive
- **Steps:**
  1. From a non-home route (e.g. `/tracking`), click **"Creators"** in the navbar.
  2. Observe navigation.
  3. From the homepage, click **"Brands"**, then **"How It Works"**, then **"Pricing"**, then
     **"FAQ"**.
- **Expected Result:** Clicking a section nav item from a different route navigates to `/` and
  then scrolls to the correct section; clicking it while already on `/` scrolls in place without
  a route change. "Home" always scrolls to the very top.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-013 — Navbar route links and auth-aware action button
- **Module:** Public / Navigation | **Priority:** High | **Type:** Positive
- **Steps:**
  1. While signed out, confirm the navbar's right-most action button.
  2. Click **"Tracking"** in the navbar.
  3. Sign in as Creator A, return to the homepage, re-check the same button.
- **Expected Result:**
  - Signed out: button reads **"Sign In"**, navigates to `/login`.
  - "Tracking" navigates to `/tracking` (a real route, not a section scroll).
  - Signed in: button reads **"Dashboard"** and navigates to the signed-in user's own portal root
    — never a role the client didn't actually have.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-014 — Mobile navigation drawer
- **Module:** Public / Navigation | **Priority:** High | **Type:** Positive
- **Preconditions:** Browser viewport narrow enough to hide the desktop nav (below `xl`, ~1280px)
- **Steps:**
  1. Narrow the viewport (or use device emulation at 390×844).
  2. Click the hamburger button (`aria-label="Open menu"`).
  3. Click a nav item inside the drawer.
  4. Re-open the drawer and press **Escape**.
  5. Re-open the drawer and click the backdrop outside the drawer panel.
- **Expected Result:**
  - Drawer opens with title "Menu" and a visible close button (`aria-label="Close menu"`).
  - Clicking any nav item both navigates/scrolls AND closes the drawer.
  - Escape closes the drawer.
  - Clicking the backdrop closes the drawer.
  - Background page scroll is locked while the drawer is open (confirm by trying to scroll the
    page behind it).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-015 — Footer links
- **Module:** Public / Footer | **Priority:** Low | **Type:** Positive
- **Steps:** 1. Scroll to the footer. 2. Click each link in "Product" (Tracking, Pricing) and
  "Company" (How it works, FAQ, Start a campaign). 3. Click the brand mark.
- **Expected Result:** Each link navigates/scrolls correctly; the brand mark scrolls to the very
  top of the homepage; copyright line reads "© 2026 Creator League. All rights reserved."
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-016 — Legacy `/projects` redirect
- **Module:** Public / Legacy redirects | **Priority:** High | **Type:** Regression
- **Steps:** 1. Navigate directly to `/projects` by typing it in the address bar. 2. Check browser
  history (back button).
- **Expected Result:** Immediately redirects to `/` and scrolls to the Projects section; the
  address bar ends up showing `/`, and clicking "Back" does **not** return to `/projects` (the
  redirect used history replacement, not a push).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-017 — Legacy `/projects/:slug` redirect
- **Module:** Public / Legacy redirects | **Priority:** Medium | **Type:** Regression
- **Steps:** 1. Navigate to `/projects/anything-at-all`.
- **Expected Result:** Same behavior as PUB-016 — redirects to the Projects section regardless of
  the slug value; no "not found" page, no fabricated project detail page.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-018 — Legacy `/creators` and `/creators/:slug` redirects
- **Module:** Public / Legacy redirects | **Priority:** Medium | **Type:** Regression
- **Steps:** 1. Navigate to `/creators`. 2. Navigate to `/creators/anyone`.
- **Expected Result:** Both redirect to the Creators homepage section with history replacement,
  same pattern as PUB-016/017.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-019 — Start Campaign form: all fields and required/optional marking
- **Module:** Public / Start Campaign form | **Priority:** Critical | **Type:** Positive
- **Steps:** 1. Navigate to `/start-campaign`. 2. Identify every field without filling anything in.
- **Expected Result:** Fields present: Name*, Email*, Company or project name*, Website or social
  link (optional), Campaign objective*, Budget range (optional, a 4-option select: Under $5,000 /
  $5,000–$15,000 / $15,000–$50,000 / $50,000+), Description and requirements*. Submit button
  reads **"Send request"**.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-020 — Start Campaign form: required-field validation
- **Module:** Public / Start Campaign form | **Priority:** Critical | **Type:** Negative
- **Steps:** 1. Click "Send request" with every field empty.
- **Expected Result:** Submission is blocked client-side; inline errors appear under each
  required field; a toast reads "Please check the highlighted fields"; focus moves to the first
  invalid field; no network request is sent (confirm via devtools Network tab).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-021 — Start Campaign form: email format validation
- **Module:** Public / Start Campaign form | **Priority:** High | **Type:** Negative
- **Steps:** 1. Fill all required fields; enter `not-an-email` in Email. 2. Submit.
- **Expected Result:** Inline validation error on the Email field; submission blocked.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-022 — Start Campaign form: boundary lengths
- **Module:** Public / Start Campaign form | **Priority:** Medium | **Type:** Boundary
- **Steps:**
  1. Enter exactly 1 character in "Campaign objective" (min is 10) and submit.
  2. Correct it to exactly 10 characters and submit.
  3. Enter exactly 19 characters in "Description and requirements" (min 20) and submit.
  4. Correct to exactly 20 and submit.
  5. Try an excessively long value (over 500 chars for objective, over 2000 for description).
- **Expected Result:** Below-minimum values are rejected with an inline error; exactly-minimum
  values are accepted; values exceeding the maximum are rejected or truncated per the form's own
  `maxLength` (not silently accepted past the server's limit).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-023 — Start Campaign form: optional website field validation
- **Module:** Public / Start Campaign form | **Priority:** Low | **Type:** Negative
- **Steps:** 1. Fill all required fields, leave Website blank, submit. 2. Repeat with Website set
  to `not-a-url`. 3. Repeat with a valid URL.
- **Expected Result:** Blank website is accepted (field is optional); an invalid non-URL value is
  rejected with an inline error; a valid URL is accepted.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-024 — Start Campaign form: successful submission and reference ID
- **Module:** Public / Start Campaign form | **Priority:** Critical | **Type:** Positive
- **Steps:** 1. Fill all required fields with valid data. 2. Submit.
- **Expected Result:** Form is replaced by a confirmation card reading "Inquiry submitted
  successfully" with a real **"Reference {id}"** value (not a placeholder or fabricated string —
  it should differ on each successful submission); buttons **"Submit another inquiry"** and
  **"Back to homepage"** are shown.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-025 — Start Campaign form: duplicate submission is allowed, not silently blocked
- **Module:** Public / Start Campaign form | **Priority:** Medium | **Type:** Negative
- **Steps:** 1. Submit the form successfully. 2. Click "Submit another inquiry". 3. Submit the
  exact same field values again.
- **Expected Result:** The second submission succeeds independently (no client-side dedupe
  blocking it) and produces its own distinct reference ID — confirm this matches current
  behavior rather than assuming a dedupe rule that doesn't exist in source.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-026 — Start Campaign form: rate limiting
- **Module:** Public / Start Campaign form | **Priority:** High | **Type:** Negative/Boundary
- **Preconditions:** Production-equivalent rate-limit config (5 submissions / 15 min) — confirm
  which config the running environment actually uses before relying on this test's exact numbers.
- **Steps:** 1. Submit the form 6 times in quick succession with valid data each time.
- **Expected Result:** After the configured limit is reached, further submissions are rejected
  with a 429 response, surfaced to the user as a toast: "Too many submissions" / "Please wait a
  while before submitting another inquiry." The already-successful earlier submissions are not
  retroactively affected.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-027 — Start Campaign form: honeypot field (requires devtools; not a normal-user flow)
- **Module:** Public / Start Campaign form | **Priority:** Medium | **Type:** Security
- **Preconditions:** Comfortable using browser devtools to inspect/modify the DOM.
- **Steps:**
  1. Open devtools, locate the hidden input labeled "Phone number" (id `brand-phone`,
     `aria-hidden`, off-screen).
  2. Programmatically set its value (e.g. via the Console: find the input and set `.value`,
     dispatch an `input` event) to any non-empty string.
  3. Fill the rest of the form normally and submit.
- **Expected Result:** The submission is silently rejected server-side; the client-visible error
  (if any) does not specifically name the honeypot field, consistent with not revealing the
  anti-spam mechanism to a bot. **This is a devtools-only check — a normal user never encounters
  this field.**
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-028 — Start Campaign form: server failure preserves entered values
- **Module:** Public / Start Campaign form | **Priority:** High | **Type:** Negative
- **Preconditions:** Ability to simulate a backend outage (e.g. stop the E2E backend process
  temporarily, or use devtools to block the request) — coordinate so this doesn't disrupt other
  testers sharing the environment.
- **Steps:** 1. Fill the form completely. 2. Make the backend unreachable. 3. Submit.
- **Expected Result:** A toast indicates the submission could not be confirmed (language should
  not falsely claim either success or definite failure when the outcome is genuinely unknown —
  e.g. "Couldn't confirm your submission"); all previously entered field values remain visible
  and unchanged in the form, not cleared.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-029 — Login, registration, and invitation entry points are reachable
- **Module:** Public / Auth entry points | **Priority:** Critical | **Type:** Positive
- **Steps:** 1. Navigate to `/login`. 2. Navigate to `/join`. 3. Navigate to
  `/accept-invite/some-made-up-token`.
- **Expected Result:** `/login` shows a real email+password form (not a placeholder); `/join`
  shows real Creator registration; the accept-invite route with a bogus token shows "This
  invitation link is invalid or has expired" (not a crash, not a generic 404).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-030 — 404 page for a genuinely unknown route
- **Module:** Public / Error handling | **Priority:** Medium | **Type:** Negative
- **Steps:** 1. Navigate to `/this-route-does-not-exist-12345`.
- **Expected Result:** A real 404 page renders — "404" eyebrow, "This page didn't make the
  league." heading, a working "Back to homepage" button. Page should be `noindex`.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-031 — Error boundary recovers from a rendering crash
- **Module:** Public / Error handling | **Priority:** Medium | **Type:** Negative
- **Preconditions:** A way to force a render error (e.g. a developer temporarily throwing in a
  component, or any naturally-occurring crash encountered during testing) — if no safe way to
  force this exists, mark this case BLOCKED and note why rather than guessing.
- **Steps:** 1. Trigger a component-level render error somewhere in the app. 2. Click "Try
  again". 3. Reload, trigger again, click "Go to homepage".
- **Expected Result:** Fallback UI shows "Something went wrong" + explanatory text, not a blank
  white screen or a raw stack trace; "Try again" attempts a local remount; "Go to homepage" is a
  plain anchor link that works even if the router itself is broken.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### PUB-032 — SEO metadata and indexing signals
- **Module:** Public / SEO | **Priority:** Low | **Type:** Visual
- **Steps:**
  1. On `/`, `/tracking`, and `/start-campaign`, inspect the page's `<title>`, meta description,
     and canonical link via devtools.
  2. On `/login`, `/join`, and the accept-invite page, inspect the `robots` meta tag.
  3. Request `/robots.txt` and `/sitemap.xml` directly.
- **Expected Result:** Public marketing pages have distinct, descriptive titles/descriptions and
  a canonical URL pointing at the production origin; auth-adjacent pages (`/login`, `/join`,
  accept-invite) are `noindex`; `robots.txt` allows all crawling and references the sitemap;
  `sitemap.xml` lists exactly the public marketing routes (`/`, `/start-campaign`, `/tracking`) —
  not `/login` or `/join`.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

---

## E. Creator Portal Test Cases

#### CRE-001 — Creator registration via the Join page
- **Module:** Creator / Registration | **Priority:** Critical | **Type:** Positive
- **Steps:** 1. Navigate to `/join`. 2. Fill Name, Country/region, Email (a fresh address, not one
  of the 5 seeded accounts), Password (≥10 chars, letter+number), X profile URL. 3. Click "Create
  my account".
- **Expected Result:** Success toast "Welcome to Creator League"; redirected to `/app/creator`
  signed in as the new account.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-002 — Registration validation: password strength
- **Module:** Creator / Registration | **Priority:** High | **Type:** Negative/Boundary
- **Steps:** 1. Attempt registration with a password under 10 characters. 2. Attempt with 10+
  characters but no digit. 3. Attempt with 10+ characters, letter+number.
- **Expected Result:** First two attempts are rejected with a clear inline message; the third
  succeeds.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-003 — Registration requires an X profile URL
- **Module:** Creator / Registration | **Priority:** Medium | **Type:** Negative
- **Steps:** 1. Fill the registration form leaving X profile URL blank. 2. Submit.
- **Expected Result:** Blocked with an inline error; hint text already states this field is
  "Required. This is recorded as a submitted profile link — not verified yet." — confirm no claim
  of verification appears anywhere near this field.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-004 — Sign in as Creator A
- **Module:** Creator / Authentication | **Priority:** Critical | **Type:** Positive
- **Account/Role:** Creator A
- **Steps:** 1. `/login`, enter Creator A's credentials. 2. Submit.
- **Expected Result:** Redirected to `/app/creator`; portal nav shows Creator-specific items only.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-005 — Overview/dashboard stat tiles and navigation
- **Module:** Creator / Overview | **Priority:** High | **Type:** Positive
- **Account/Role:** Creator A
- **Steps:** 1. Go to `/app/creator`. 2. Click "Available campaigns", then go back and click
  "Pending applications", then "Accepted campaigns".
- **Expected Result:** Seven stat tiles total (Available campaigns, Pending applications,
  Accepted campaigns, Awaiting admin review, With brand for review, Approved submissions, Changes
  requested); the first three are clickable and deep-link to the Campaigns page with the correct
  tab pre-selected; the last four are informational only.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-006 — Campaign discovery: search and platform filter
- **Module:** Creator / Campaign discovery | **Priority:** High | **Type:** Positive
- **Account/Role:** Creator A
- **Steps:** 1. Go to `/app/creator/campaigns` (Discover tab, default). 2. Type a search term. 3.
  Select a platform filter. 4. Clear both.
- **Expected Result:** Results update to match the search term and/or platform; clearing both
  restores the full list; empty-result state reads "No campaigns match those filters" / "Check
  back soon, or try a different search."
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-007 — Campaign discovery: pagination
- **Module:** Creator / Campaign discovery | **Priority:** Medium | **Type:** Positive
- **Preconditions:** More than 9 active campaigns exist (9 per page) — if fewer exist, mark NOT
  APPLICABLE rather than forcing extra data creation outside this plan's intended flow.
- **Steps:** 1. On Discover tab, navigate to page 2 and beyond.
- **Expected Result:** Pagination controls work correctly; no duplicate or skipped campaigns
  across pages.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-008 — Campaign detail page content
- **Module:** Creator / Campaign detail | **Priority:** High | **Type:** Positive
- **Account/Role:** Creator A
- **Steps:** 1. Open any campaign's detail page from Discover.
- **Expected Result:** Description, Requirements, Eligibility criteria, Submission instructions
  each appear only if non-empty for that campaign; sidebar shows Start/End date, Application
  deadline, Participant limit, Planned budget with the explicit disclaimer "not a per-creator
  payment amount or guarantee," and target platform badges.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-009 — Apply to a campaign (happy path)
- **Module:** Creator / Application | **Priority:** Critical | **Type:** Positive
- **Account/Role:** Creator A
- **Preconditions:** An ACTIVE campaign with no existing application from Creator A, deadline not
  passed
- **Steps:**
  1. On the campaign detail page, click **"Apply to this campaign"**.
  2. Optionally fill "Message (optional)".
  3. Click **"Submit application"**.
  4. Observe the dialog's own success view before dismissing it.
  5. Click **"Done"**.
- **Expected Result:**
  - Dialog shows success title "Application submitted" and the message "Your application to
    {title} is pending admin review." — this must remain visible long enough to read and act on,
    not disappear on its own before "Done" is clicked (regression — see REG-003).
  - After dismissing, the "Apply" button is replaced by a "Your application:" card showing a
    Pending-style badge.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-010 — Cannot apply twice to the same campaign
- **Module:** Creator / Application | **Priority:** Critical | **Type:** Negative
- **Preconditions:** Creator A has already applied to a campaign (from CRE-009)
- **Steps:** 1. Return to that same campaign's detail page.
- **Expected Result:** No "Apply" button is shown at all; only the "Your application:" status
  card. There is no way through the UI to submit a second application to the same campaign.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-011 — Reapplication after withdrawal/rejection is permanently blocked (known limitation)
- **Module:** Creator / Application | **Priority:** High | **Type:** Negative
- **Preconditions:** A campaign where Creator A's application has been rejected, or Creator A has
  withdrawn (requires Admin cooperation — see ADM-xxx/XPT-004 for the Admin side)
- **Steps:** 1. After the application is rejected or withdrawn, return to that campaign's detail
  page.
- **Expected Result:** The "Apply" button never reappears for this creator on this campaign,
  regardless of how much time passes or whether the campaign is otherwise still ACTIVE. **This is
  confirmed, deliberate current behavior (global, status-independent database uniqueness
  constraint), not a bug to report** — the test confirms the documented limitation holds, it does
  not expect reapplication to work.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-012 — Applications are closed after the deadline
- **Module:** Creator / Application | **Priority:** Medium | **Type:** Negative/Boundary
- **Preconditions:** A campaign with an application deadline in the past, no existing application
- **Steps:** 1. Open that campaign's detail page.
- **Expected Result:** Instead of an Apply button, a card reads "Applications are closed — the
  deadline has passed."
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-013 — My Applications tab reflects status changes
- **Module:** Creator / Application status | **Priority:** High | **Type:** Positive
- **Preconditions:** Requires Admin action (ADM-xxx) between steps — note the dependency.
- **Steps:** 1. Note Creator A's application as Pending on the My Applications tab. 2. (Coordinate
  with an Admin session) have the application Accepted. 3. Refresh/revisit the tab.
- **Expected Result:** Status badge updates to reflect the Admin's decision without requiring the
  creator to do anything beyond reloading; an in-app notification should also appear (see
  CRE-030).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-014 — Withdraw a pending application
- **Module:** Creator / Application | **Priority:** Medium | **Type:** Positive
- **Preconditions:** A fresh PENDING application exists (use a disposable test scenario, not
  CRE-009's campaign, if you intend to keep that one for later workflow tests)
- **Steps:** 1. On My Applications, find the pending application and withdraw it (if a withdraw
  action is exposed in this tab — confirm its exact location before assuming).
- **Expected Result:** Status changes to Withdrawn; per CRE-011, this campaign becomes permanently
  unavailable for reapplication by this creator.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-015 — Accepted participation shows deliverables
- **Module:** Creator / Participation | **Priority:** Critical | **Type:** Positive
- **Preconditions:** Creator A has an ACCEPTED application/active participation on a campaign
  with at least one deliverable (requires Admin cooperation to add a deliverable — see ADM-xxx)
- **Steps:** 1. Open that campaign's detail page as Creator A.
- **Expected Result:** Deliverables section appears with each deliverable's title,
  description/instructions, platform, and due date.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-016 — Submit content for a deliverable
- **Module:** Creator / Submission | **Priority:** Critical | **Type:** Positive
- **Steps:**
  1. On a deliverable with no existing submission, fill **Post URL** (required), **Platform**
     (required), Caption (optional), Notes for the reviewer (optional).
  2. Click **"Submit"**.
- **Expected Result:** Toast "Submitted for review"; the deliverable now shows a status badge
  ("Awaiting review" or similar).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-017 — Submission field validation
- **Module:** Creator / Submission | **Priority:** High | **Type:** Negative
- **Steps:** 1. Attempt to submit with Post URL blank. 2. Attempt with Platform unselected.
- **Expected Result:** Both are blocked with inline validation; no request sent.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-018 — Resubmission after "Changes requested"
- **Module:** Creator / Submission versions | **Priority:** High | **Type:** Positive
- **Preconditions:** Admin (or Brand, if forwarded) has set a submission's status to "Changes
  requested" (see ADM-xxx/BRD-xxx)
- **Steps:** 1. Return to that deliverable. 2. Observe the reviewer's feedback/comment. 3. Fill
  the form again with updated content. 4. Click **"Resubmit"**.
- **Expected Result:** A new version is created; the "Current (version N)" label increments;
  older versions remain accessible under "Previous versions"; prior reviewer feedback remains
  visible, attributed to "Admin" or "Brand" with its own date and comment.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-019 — Submission version history is accurate and ordered
- **Module:** Creator / Submission versions | **Priority:** Medium | **Type:** Positive
- **Preconditions:** A deliverable with 3+ submission versions
- **Steps:** 1. Open "Previous versions". 2. Click through each.
- **Expected Result:** Versions are labeled in order ("Version 1", "Version 2", ...); each
  version's own post URL/caption/notes are shown correctly, not mixed up with another version's.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-020 — Earnings page: empty state
- **Module:** Creator / Earnings | **Priority:** Medium | **Type:** Positive
- **Preconditions:** A creator account (e.g. a fresh registration from CRE-001) with no payment
  records yet
- **Steps:** 1. Go to `/app/creator/earnings`.
- **Expected Result:** Subheading explicitly states this is "A read-only history of payment
  records an admin has created for you. Nothing here is generated automatically from campaign
  activity." Empty state: "No payment records yet" / "Once an admin creates a payment record for
  you, it will appear here."
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-021 — Earnings page: populated state and no transfer-implying language
- **Module:** Creator / Earnings | **Priority:** Critical | **Type:** Negative
- **Preconditions:** Admin has created at least one payment record for Creator A (see ADM-xxx)
- **Steps:** 1. Go to Earnings as Creator A. 2. Read every visible string on the page carefully.
- **Expected Result:** Per-currency stat tiles (Total paid, Pending, Processing, Failed) and a
  payment history card are shown with correct amount formatting and status badge. **No text
  anywhere implies a bank transfer, blockchain transaction, or any automatic payment actually
  occurred** — only that an admin recorded information.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-022 — Referrals: own code and self-referral block
- **Module:** Creator / Referrals | **Priority:** High | **Type:** Negative
- **Account/Role:** Creator A
- **Steps:** 1. Go to `/app/creator/referrals`. 2. Note your own referral code. 3. Enter your own
  code into the redeem form and submit.
- **Expected Result:** Subheading explicitly states "Commission amounts aren't calculated yet —
  this page only tracks the relationship itself." Self-referral is rejected with a clear error.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-023 — Referrals: successful redemption (one-time only)
- **Module:** Creator / Referrals | **Priority:** High | **Type:** Positive
- **Preconditions:** Two creator accounts, one with a known referral code, the other not yet
  referred by anyone (use fresh registrations from CRE-001 rather than the seeded A/B accounts, to
  avoid permanently consuming their one-time referral slot)
- **Steps:** 1. As the un-referred account, enter the other's code in "e.g. AB12CD34"-style input.
  2. Click **"Apply code"**. 3. Attempt to redeem a second code afterward.
- **Expected Result:** First redemption succeeds (toast "Referral code applied"); the "Were you
  referred?" form is replaced by a "You were referred by" card; a second redemption attempt is
  rejected since it can only be done once.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-024 — Referrals: mutual-loop rejection
- **Module:** Creator / Referrals | **Priority:** Medium | **Type:** Negative
- **Preconditions:** Creator X has already redeemed Creator Y's code (from CRE-023)
- **Steps:** 1. As Creator Y, attempt to redeem Creator X's code.
- **Expected Result:** Rejected — two creators cannot refer each other in a loop.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-025 — Referrals: no commission or reward figure is ever shown
- **Module:** Creator / Referrals | **Priority:** Critical | **Type:** Negative
- **Steps:** 1. Review the entire Referrals page, including the "Creators you've referred" and
  "Brands you've referred" lists, for any dollar amount, percentage, or reward claim.
- **Expected Result:** No commission, revenue-share, or reward figure appears anywhere on this
  page — only relationship records (who referred whom, when).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-026 — Wallet: add a wallet with validation
- **Module:** Creator / Wallet | **Priority:** Critical | **Type:** Negative then Positive
- **Steps:**
  1. Click **"Add wallet"**.
  2. Enter an address under 10 characters, network under 2 characters; submit.
  3. Correct both to valid-length values; optionally add a Label; check "Set as primary"; submit.
- **Expected Result:** Step 2 is blocked with inline errors ("Enter a wallet address" / "Enter a
  network (e.g. BEP20)"), no request sent. Step 3 succeeds (toast "Wallet added"); the dialog
  explicitly states "Never enter a private key or seed phrase — we never ask for one."
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-027 — Wallet: new wallet shows Unverified, never implies verification
- **Module:** Creator / Wallet | **Priority:** Critical | **Type:** Negative
- **Preconditions:** A wallet added in CRE-026
- **Steps:** 1. Inspect the wallet card's badge and all visible text.
- **Expected Result:** Badge reads "Unverified"; no code path should ever change this to a
  "verified" state through normal use — confirm it stays Unverified indefinitely with no action
  available to change it.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-028 — Wallet: set primary and remove with confirmation
- **Module:** Creator / Wallet | **Priority:** High | **Type:** Positive
- **Preconditions:** At least 2 wallets added
- **Steps:**
  1. Click **"Set as primary"** on a non-primary wallet.
  2. Click **"Remove"** on any wallet.
  3. In the confirmation dialog ("Remove this wallet?"), click **Cancel**.
  4. Click "Remove" again, then confirm.
- **Expected Result:** Step 1: star icon moves to the newly-primary wallet, toast "Primary wallet
  updated". Step 3: dialog closes, wallet remains. Step 4: wallet disappears, toast "Wallet
  removed". If removing the primary wallet specifically, the dialog's description should warn
  that no other wallet is auto-promoted.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-029 — Profile: edit details and social account self-reporting
- **Module:** Creator / Profile | **Priority:** High | **Type:** Positive
- **Steps:**
  1. Go to `/app/creator/profile`. Edit profile details, save.
  2. Add/update the X (required) and at least one other platform's profile URL.
  3. For a non-YouTube platform, click **"Submit statistics"**, fill Followers/Following/Posts,
     optionally an evidence link, submit.
- **Expected Result:** Profile section explains statistics are "self-reported and reviewed by an
  admin — except YouTube... Other platforms stay manual for now." Submission dialog explicitly
  states "Nothing here is independently verified." After submitting, the card shows "Pending
  review".
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-030 — Notifications: bell, badge, and resolution to the correct destination
- **Module:** Creator / Notifications | **Priority:** High | **Type:** Positive
- **Preconditions:** At least one unread notification exists (triggered by an Admin
  accepting/rejecting an application — see ADM-xxx/XPT-004)
- **Steps:**
  1. Observe the bell's unread badge count.
  2. Open the dropdown.
  3. Click the notification.
  4. Separately, visit `/app/notifications` directly.
- **Expected Result:** Badge shows the correct count (capped display at "9+" if very high);
  clicking a notification marks it read AND navigates to the correct destination (e.g. an
  application-decision notification → My Applications tab); "View all notifications" link works.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-031 — YouTube sync is honestly unavailable without real API configuration
- **Module:** Creator / Social metrics | **Priority:** Critical | **Type:** Negative
- **Preconditions:** Standard E2E environment with `YOUTUBE_API_KEY` unset (do not configure a
  real key for this test)
- **Steps:** 1. On the Profile page, add a YouTube profile URL. 2. Observe the available action.
- **Expected Result:** No real "Sync from YouTube" button appears; instead, the same manual
  "Submit statistics" self-reported flow used by every other platform is offered. **This must
  never silently attempt a real external call** — confirm via the Network tab that no request to
  any Google/YouTube domain is made.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-032 — Analytics page only shows admin-approved statistics
- **Module:** Creator / Analytics | **Priority:** High | **Type:** Negative
- **Preconditions:** One platform with an Admin-approved submission, another with only a pending
  submission
- **Steps:** 1. Go to `/app/creator/analytics`.
- **Expected Result:** Only the approved platform's data appears; the pending-only platform does
  not show up here (it's visible on Profile, not Analytics, until approved); each shown card notes
  "API-verified" or "Self-reported" plus a last-updated date.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-033 — Analytics empty state
- **Module:** Creator / Analytics | **Priority:** Low | **Type:** Positive
- **Preconditions:** A creator with no approved statistics at all
- **Steps:** 1. Go to Analytics.
- **Expected Result:** "No reviewed statistics yet" empty state with guidance pointing back to
  Profile.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-034 — Session expiry redirects to login
- **Module:** Creator / Session | **Priority:** High | **Type:** Negative
- **Steps:** 1. Sign in. 2. Expire the session (e.g. clear cookies for the site, or wait out the
  session lifetime if practical). 3. Attempt to navigate within the portal.
- **Expected Result:** Redirected to `/login`, not shown a broken or stale authenticated page.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-035 — Logout
- **Module:** Creator / Session | **Priority:** Critical | **Type:** Positive
- **Steps:** 1. Open the account menu (avatar/name, never the raw email on the trigger itself). 2.
  Click "Log out". 3. Attempt to navigate back to `/app/creator` directly.
- **Expected Result:** Redirected out of the portal (e.g. to `/login`); the account menu's
  trigger never showed the raw email before logout — only inside the opened dropdown.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### CRE-036 — Wrong-role access attempt
- **Module:** Creator / Access control | **Priority:** Critical | **Type:** Security
- **Account/Role:** Creator A
- **Steps:** 1. While signed in as Creator A, navigate directly to `/app/brand` and `/app/admin`.
- **Expected Result:** Redirected to `/app/unauthorized` with heading "You don't have access to
  this area" — never shown actual Brand or Admin content.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

---

## F. Brand Portal Test Cases

#### BRD-001 — Valid invitation acceptance creates a working account
- **Module:** Brand / Invitation | **Priority:** Critical | **Type:** Positive
- **Preconditions:** A fresh brand invitation created by Admin (see ADM-xxx) with its raw link
- **Steps:** 1. Open the invitation link. 2. Confirm heading "Activate your brand account" and
  the correct company/contact name shown. 3. Fill Password and Confirm password. 4. Click
  **"Activate account"**. 5. Log out, then sign back in with the chosen password.
- **Expected Result:** Toast "Your brand account is ready"; redirected to `/app/brand`; re-login
  with the same credentials succeeds independently (confirms the password was really set, not
  just a one-time session).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-002 — Expired invitation cannot be accepted
- **Module:** Brand / Invitation | **Priority:** High | **Type:** Negative
- **Preconditions:** An invitation past its real expiry (coordinate with Admin/dev tooling for a
  backdated one if needed — do not fabricate a bypass)
- **Steps:** 1. Open the expired invitation's link.
- **Expected Result:** "This invitation link is invalid or has expired" — no password form shown.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-003 — Revoked invitation cannot be accepted
- **Module:** Brand / Invitation | **Priority:** High | **Type:** Negative
- **Preconditions:** Admin has revoked a pending invitation (see ADM-xxx)
- **Steps:** 1. Open the revoked invitation's link.
- **Expected Result:** Same invalid/expired message as BRD-002 — a revoked link is
  indistinguishable from an expired one to the recipient (by design, no detail leaked).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-004 — Already-accepted invitation link cannot be reused
- **Module:** Brand / Invitation | **Priority:** High | **Type:** Negative
- **Preconditions:** An invitation already accepted once (e.g. from BRD-001)
- **Steps:** 1. Revisit the exact same link a second time.
- **Expected Result:** Same invalid/expired message; no duplicate account is created.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-005 — Invalid/tampered token leaks no internal detail
- **Module:** Brand / Invitation | **Priority:** Medium | **Type:** Security
- **Steps:** 1. Navigate to `/accept-invite/clearly-made-up-token-xyz`.
- **Expected Result:** Same generic invalid/expired message; page source contains no SQL error,
  stack trace, or other internal detail.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-006 — Sign in and out as Brand A
- **Module:** Brand / Authentication | **Priority:** Critical | **Type:** Positive
- **Account/Role:** Brand A
- **Steps:** 1. Sign in via `/login`. 2. Confirm portal root loads. 3. Log out via account menu.
- **Expected Result:** Signed in → `/app/brand`; nav shows only Brand-specific items; logout
  returns to a signed-out state.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-007 — Brand profile edit
- **Module:** Brand / Profile | **Priority:** Medium | **Type:** Positive
- **Account/Role:** Brand A
- **Steps:** 1. Go to `/app/brand/profile`. 2. Edit Company name, Contact name, Website. 3. Save.
- **Expected Result:** Toast "Profile updated"; values persist after a page reload.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-008 — Create a campaign draft with only the required field
- **Module:** Brand / Campaign draft | **Priority:** High | **Type:** Boundary
- **Account/Role:** Brand A
- **Steps:** 1. Go to `/app/brand/campaigns/new`. 2. Enter only a Title (≥3 chars). 3. Save as
  draft (without clicking "Submit for review").
- **Expected Result:** Draft saves successfully with every other field empty — confirm Title is
  genuinely the only required field for *saving* (distinct from what's required to *submit for
  review*, tested separately in BRD-010).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-009 — Campaign draft field validation
- **Module:** Brand / Campaign draft | **Priority:** Medium | **Type:** Negative/Boundary
- **Steps:**
  1. Enter a Title under 3 characters; attempt to save.
  2. Set Start date after End date; attempt to save.
  3. Select 6 target platforms (max is 5), if the UI allows attempting it.
- **Expected Result:** Title under 3 chars is rejected ("Title must be at least 3 characters");
  start-after-end is rejected on the End date field ("Start date must be before end date");
  platform selection is capped at 5, either by disabling further selection or rejecting on save.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-010 — Submit for review: completeness gate
- **Module:** Brand / Campaign review | **Priority:** Critical | **Type:** Negative then Positive
- **Steps:**
  1. On a draft missing objective, description, target platforms, and with zero deliverables,
     click "Submit for review".
  2. Note the exact error listing what's missing.
  3. Fill in objective (≥5 chars), description (≥10 chars), select ≥1 platform, and add at least
     one deliverable on the campaign's detail page.
  4. Submit for review again.
- **Expected Result:** Step 1 fails with a message listing every missing requirement by name
  (e.g. "Before submitting for review, add: objective, at least one deliverable."). Step 4
  succeeds; `reviewStatus` becomes "pending review" and `BrandReviewControls` updates accordingly.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-011 — Editing is blocked once pending/approved/rejected
- **Module:** Brand / Campaign editing | **Priority:** High | **Type:** Negative
- **Preconditions:** A campaign with `reviewStatus` = PENDING_REVIEW (from BRD-010)
- **Steps:** 1. Attempt to find and use an Edit action on this campaign.
- **Expected Result:** No Edit action is available while pending review (or approved, or
  rejected) — editing is confirmed to only ever be possible from DRAFT or CHANGES_REQUESTED.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-012 — Withdraw a pending review
- **Module:** Brand / Campaign review | **Priority:** Medium | **Type:** Positive
- **Preconditions:** A campaign pending review
- **Steps:** 1. Click **"Withdraw"** in `BrandReviewControls`.
- **Expected Result:** Review status returns to DRAFT; campaign becomes editable again; the
  review-controls text updates to the DRAFT-state message.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-013 — Brand has no way to activate a campaign themselves
- **Module:** Brand / Campaign approval guard | **Priority:** Critical | **Type:** Security/Negative
- **Preconditions:** A campaign with `reviewStatus` = APPROVED (requires Admin approval first —
  see ADM-xxx)
- **Steps:**
  1. On the campaign detail page as Brand A, look for any status/activate control.
  2. If comfortable inspecting via devtools, confirm no `PATCH`/status-changing network request
     to activate a campaign is ever available from this page's own UI.
- **Expected Result:** No activation button or control exists anywhere in the Brand Portal, even
  for an already-approved campaign — only Admin can activate. This must hold regardless of review
  status.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-014 — Rejected/changes-requested review shows the right message and recovery path
- **Module:** Brand / Campaign review | **Priority:** Medium | **Type:** Negative
- **Preconditions:** Admin has set a campaign's review to REJECTED, and separately another to
  CHANGES_REQUESTED (see ADM-xxx)
- **Steps:** 1. View each campaign's `BrandReviewControls` message and available actions.
- **Expected Result:** REJECTED: message states it was not approved; this is terminal — no
  further action is offered on this review cycle. CHANGES_REQUESTED: message prompts editing and
  resubmission; Edit becomes available again.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-015 — Campaign detail tabs, including Submissions requiring an explicit click
- **Module:** Brand / Campaign detail | **Priority:** High | **Type:** Usability
- **Steps:** 1. Open any campaign detail page. 2. Note which tab is active by default. 3. Click
  each tab: Overview, Deliverables, Creators, Submissions.
- **Expected Result:** **Overview is the default/active tab on page load — Submissions is NOT
  visible until explicitly clicked.** All four tabs load their respective content correctly when
  clicked.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-016 — Review a submission forwarded by Admin: Approve
- **Module:** Brand / Submission review | **Priority:** Critical | **Type:** Positive
- **Preconditions:** Admin has forwarded a creator's submission to Brand A for a campaign that
  requires brand approval (see ADM-xxx/XPT-005)
- **Steps:** 1. Open the campaign, click the Submissions tab. 2. Confirm the card shows "Creator:
  {name}" and "Deliverable: {title}" and the note "Forwarded to you — your decision is needed."
  3. Click **Approve** (optionally add a comment first).
- **Expected Result:** Submission status updates to Approved; the status note and available
  actions update accordingly; no action is offered on an already-decided submission.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-017 — Review a submission: Reject and Request changes
- **Module:** Brand / Submission review | **Priority:** High | **Type:** Negative
- **Preconditions:** A second forwarded submission
- **Steps:** 1. Click **Request changes** with a comment. 2. On a separate forwarded submission,
  click **Reject** with a comment.
- **Expected Result:** Each action updates status correctly and records the comment in review
  history, attributed to "Brand".
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-018 — Submission never forwarded shows the correct explanatory note
- **Module:** Brand / Submission review | **Priority:** Medium | **Type:** Positive
- **Preconditions:** A submission still with Admin (SUBMITTED/ADMIN_REVIEW status, never
  forwarded)
- **Steps:** 1. View the Submissions tab.
- **Expected Result:** Note reads "With the Creator League team for initial review — you'll see
  it here if it's forwarded to you." No Approve/Reject/Request-changes buttons shown.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-019 — Submission decided directly by Admin (never forwarded) shows correct note
- **Module:** Brand / Submission review | **Priority:** Low | **Type:** Positive
- **Preconditions:** Admin has approved/rejected a submission directly without forwarding, on a
  campaign that doesn't require brand approval
- **Steps:** 1. View that submission on the Submissions tab, if visible at all.
- **Expected Result:** If shown, note reads "Decided directly by the Creator League team — no
  action was needed from you."
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-020 — Billing overview: outstanding balances by currency
- **Module:** Brand / Billing | **Priority:** High | **Type:** Positive
- **Preconditions:** At least one issued, unpaid invoice for Brand A
- **Steps:** 1. Go to `/app/brand/billing`.
- **Expected Result:** Overview shows overdue count, awaiting-verification count, and per-currency
  outstanding balance; invoice list below loads/retries independently of the overview section.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-021 — Bank instructions display (configured vs. not configured)
- **Module:** Brand / Billing | **Priority:** Medium | **Type:** Positive/Negative
- **Steps:** 1. Open an invoice detail page in a currency Admin has NOT configured bank
  instructions for. 2. Open one where Admin HAS configured them (see ADM-xxx).
- **Expected Result:** Unconfigured: "Payment instructions unavailable" (clear message, not a
  blank space or error). Configured: real admin-entered bank details are shown (never fabricated
  by the frontend).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-022 — Submit payment proof: required fields and file types
- **Module:** Brand / Billing | **Priority:** Critical | **Type:** Negative then Positive
- **Preconditions:** An issued invoice with `outstandingCents > 0`
- **Steps:**
  1. Attempt to submit with Amount, Date, Method, or the file missing, one at a time.
  2. Attempt to upload a file that is not JPG/PNG/PDF (e.g. a `.txt` renamed to `.pdf`, if you
     want to also test BRD-023's magic-byte check here).
  3. Fill everything correctly with a real JPG/PNG/PDF file; submit.
- **Expected Result:** Each missing-field attempt is blocked client-side with a toast, no request
  sent. A genuinely valid submission succeeds: toast "Payment proof submitted — we'll verify it
  and update your invoice."
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-023 — File upload rejects content that doesn't match its claimed type
- **Module:** Brand / Billing — file validation | **Priority:** High | **Type:** Security
- **Steps:** 1. Create a file with `.pdf` extension but plain-text content (not a real PDF binary
  header). 2. Attempt to upload it as payment evidence.
- **Expected Result:** Rejected — the backend sniffs real file-signature bytes, not just the
  extension/MIME type claimed by the browser. Error: "Unsupported or unrecognized file. Upload a
  JPG, PNG, or PDF." surfaced via toast.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-024 — Payment proof submission preserves values on failure
- **Module:** Brand / Billing | **Priority:** Medium | **Type:** Negative
- **Preconditions:** Ability to force a submission failure (e.g. temporary backend unavailability)
- **Steps:** 1. Fill the form completely. 2. Force a failure. 3. Submit.
- **Expected Result:** Error toast shown; all entered field values remain in the form (file
  selection may need to be re-attached depending on browser file-input behavior — note which is
  observed).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-025 — Payment status visibility after Admin verification/rejection
- **Module:** Brand / Billing | **Priority:** High | **Type:** Positive
- **Preconditions:** Admin has verified one submission and rejected another (see ADM-xxx/XPT-006)
- **Steps:** 1. Revisit each invoice.
- **Expected Result:** Verified: invoice status updates toward Paid/Partially paid, outstanding
  balance decreases correctly. Rejected: invoice amount is unaffected; a clear rejected status is
  shown for that submission (not silently hidden).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-026 — Brand A cannot see Brand B's campaign via direct URL
- **Module:** Brand / Isolation | **Priority:** Critical | **Type:** Security
- **Account/Role:** Brand A
- **Preconditions:** A campaign belonging to Brand B, with its id known (e.g. from an Admin view)
- **Steps:** 1. As Brand A, navigate directly to `/app/brand/campaigns/{brand-b-campaign-id}`.
- **Expected Result:** A not-found/error state is shown — never Brand B's real campaign data.
  Confirm via devtools this is a 404 response, not a 403 that would confirm the id's existence.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-027 — Brand A cannot access Brand B's billing evidence via direct URL/API
- **Module:** Brand / Isolation | **Priority:** Critical | **Type:** Security
- **Steps:** 1. As Brand A, attempt to access Brand B's invoice detail page and evidence-file
  download link directly, using known/guessed ids.
- **Expected Result:** Denied in both cases — the automated suite already has dedicated coverage
  for this (`billing-evidence.test.ts`); this manual check confirms the same holds true visibly
  in the browser, including the id-substitution variant (same submission id, different invoice
  id in the URL).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-028 — Brand A's own campaigns list never includes Brand B's campaigns
- **Module:** Brand / Isolation | **Priority:** High | **Type:** Security
- **Steps:** 1. As Brand A, view the full campaigns list.
- **Expected Result:** Only Brand A's own campaigns ever appear, regardless of how many Brand B
  campaigns exist.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### BRD-029 — Wrong-role and anonymous access to Brand routes
- **Module:** Brand / Access control | **Priority:** Critical | **Type:** Security
- **Steps:** 1. Signed out, navigate to `/app/brand`. 2. Signed in as Creator A, navigate to
  `/app/brand`.
- **Expected Result:** Signed out → redirected to `/login`. Signed in as wrong role → redirected
  to `/app/unauthorized`, never shown real Brand content either way.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

---

## G. Admin Portal Test Cases

#### ADM-001 — Admin sign-in and route protection
- **Module:** Admin / Authentication | **Priority:** Critical | **Type:** Positive
- **Account/Role:** Admin
- **Steps:** 1. Sign in. 2. Confirm `/app/admin` loads with the full nav (People, Campaigns,
  Financial Management, System groups).
- **Expected Result:** All admin nav groups/items are visible; no "access denied" anywhere for
  the Admin's own routes.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-002 — Overview metrics
- **Module:** Admin / Overview | **Priority:** Medium | **Type:** Positive
- **Steps:** 1. View `/app/admin`.
- **Expected Result:** Subtitle states "Live counts from the campaign database — nothing here is
  estimated." 8 stat tiles (Total/Active/Draft/Completed campaigns, Pending applications, Pending
  submissions, Awaiting brand review, Active participants) show plausible, internally-consistent
  numbers.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-003 — Creator search and filters
- **Module:** Admin / Creator management | **Priority:** High | **Type:** Positive
- **Steps:** 1. Go to `/app/admin/creators`. 2. Search by name/email. 3. Filter by platform. 4.
  Filter by verification status.
- **Expected Result:** Each filter narrows results correctly and can be combined; subtitle notes
  "No engagement figures or scores are shown here — none are calculated anywhere in this app
  yet."
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-004 — Creator detail tabs
- **Module:** Admin / Creator management | **Priority:** High | **Type:** Positive
- **Steps:** 1. Open a creator's detail page. 2. Click Profile, Social accounts, Referrals,
  Campaign participation tabs. 3. Click "View payment history" and "View wallets".
- **Expected Result:** Each tab loads correct, creator-specific data; the two buttons correctly
  deep-link to the Payouts page pre-filtered to this creator.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-005 — Deactivate and reactivate a Creator account
- **Module:** Admin / Account management | **Priority:** Critical | **Type:** Positive
- **Preconditions:** Use Creator B for this (not Creator A, to avoid disrupting other tests using
  A) — reactivate immediately after to leave the account usable for future test runs
- **Steps:**
  1. On Creator B's detail page, click **"Deactivate"**.
  2. In the confirm dialog ("Deactivate this account?"), click Cancel.
  3. Click Deactivate again, confirm.
  4. (In a separate browser/session) attempt to sign in as Creator B.
  5. Reactivate Creator B.
- **Expected Result:** Cancel makes no change. Confirmed deactivation blocks that account's next
  login/request immediately (session-based, no JWT lag). Reactivation restores normal access.
  **Existing campaigns/payments/wallets for the deactivated account are never cascaded or
  altered** — confirm their data is untouched throughout.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-006 — Create a Brand invitation
- **Module:** Admin / Brand management | **Priority:** Critical | **Type:** Positive
- **Steps:** 1. Go to `/app/admin/brands`. 2. Click "Invite a brand". 3. Fill "Brand contact
  email", "Company name", "Contact name". 4. Click "Create invitation". 5. Copy the one-time link.
- **Expected Result:** Two-step dialog: create → shows the real, copyable link once; "Copy"
  button changes to "Copied" briefly; "Done" closes it. The invitation appears in the list as
  Pending.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-007 — Revoke a pending invitation
- **Module:** Admin / Brand management | **Priority:** High | **Type:** Positive
- **Preconditions:** A pending invitation from ADM-006
- **Steps:** 1. Click **Revoke**. 2. In "Revoke this invitation?", click Cancel. 3. Click Revoke
  again, confirm.
- **Expected Result:** Cancel makes no change; confirmed revocation marks the invitation Revoked
  and its link stops working (see BRD-003).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-008 — Deactivate/reactivate a Brand account
- **Module:** Admin / Account management | **Priority:** Critical | **Type:** Positive
- **Preconditions:** Use Brand B, reactivate afterward
- **Steps:** Same pattern as ADM-005, on Brand B.
- **Expected Result:** Same as ADM-005 — confirm/cancel behave correctly; deactivation takes
  immediate effect; existing data untouched.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-009 — Create a campaign as Admin (reviewStatus null — unrestricted activation)
- **Module:** Admin / Campaign management | **Priority:** Critical | **Type:** Positive
- **Steps:** 1. Create a new campaign directly as Admin (not via a Brand draft). 2. Attempt to
  activate it immediately via the lifecycle controls.
- **Expected Result:** Activation succeeds immediately — an Admin-created campaign's `reviewStatus`
  is `null`, which is explicitly exempted from the approval guard. This confirms the guard
  doesn't over-apply to campaigns that were never meant to go through brand review at all.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-010 — Cannot activate a brand-authored campaign before approval (regression)
- **Module:** Admin / Campaign approval guard | **Priority:** Critical | **Type:** Security/Negative
- **Preconditions:** A brand-authored campaign still at `reviewStatus` = PENDING_REVIEW or DRAFT
  (not yet APPROVED)
- **Steps:** 1. On this campaign's detail page, attempt to use the lifecycle controls' "Activate"
  action.
- **Expected Result:** Blocked with an error referencing the review not being approved — exact
  backend message: "This campaign's review has not been approved, so it cannot be activated."
  **This is the single most important regression check in this entire plan** — see REG-001.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-011 — Activate a campaign after approval
- **Module:** Admin / Campaign management | **Priority:** Critical | **Type:** Positive
- **Preconditions:** A brand-authored campaign Admin has approved (reviewStatus = APPROVED)
- **Steps:** 1. Click the review-approval action (Approve) if not already done. 2. Confirm
  approving does NOT itself activate the campaign — status should remain non-ACTIVE immediately
  after approval. 3. Separately use the lifecycle control to Activate.
- **Expected Result:** Approval and activation are two genuinely separate, explicit actions — the
  campaign status must not silently become ACTIVE as a side effect of approval alone.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-012 — Campaign review: Approve/Reject/Request changes have no confirmation dialog (confirmed current behavior)
- **Module:** Admin / Campaign review | **Priority:** Medium | **Type:** Negative
- **Steps:** 1. On a pending-review campaign, click **Approve** (or Reject, or Request changes).
- **Expected Result (documenting actual current behavior, not a desired/expected fix):** The
  decision is applied immediately with no intermediate confirmation step of any kind. **This is
  not previously flagged in any prior audit as a confirmed gap — record it as a new observation
  if it still holds**, rather than assuming a confirmation dialog exists just because other admin
  actions (deactivation, invitation revocation, invoice issuance, payment verify/reject) do have
  one.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-013 — Campaign lifecycle status transitions each require confirmation
- **Module:** Admin / Campaign management | **Priority:** High | **Type:** Positive
- **Steps:** 1. From DRAFT, click Activate; cancel the confirm dialog; confirm it again. 2. From
  ACTIVE, try Pause, then Mark completed, then Archive — each via its own confirm dialog.
- **Expected Result:** Every lifecycle-status button opens a `ConfirmDialog` titled after the
  action itself before applying; cancel makes no change; confirm applies it. ARCHIVED is terminal
  — no further transition is offered from it.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-014 — Applications: Accept/Reject have no confirmation dialog (confirmed current behavior)
- **Module:** Admin / Applications | **Priority:** Medium | **Type:** Negative
- **Steps:** 1. On a pending application, click **Accept** (or Reject on a different one).
- **Expected Result:** Decision applies immediately, no confirmation step — same pattern as
  ADM-012. Record as current behavior, not a defect to silently "expect" a dialog for.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-015 — Participant limit is enforced
- **Module:** Admin / Participants | **Priority:** Critical | **Type:** Boundary
- **Preconditions:** A campaign with `participantLimit` set to a small number (e.g. 1), and at
  least 2 pending applications for it
- **Steps:** 1. Accept the first application. 2. Attempt to accept the second.
- **Expected Result:** First acceptance succeeds, participant count reaches the limit. Second
  acceptance is rejected with a clear "participant limit reached"-style error; the persisted
  participant count stays at the limit, never exceeding it. **(This manually verifies the visible
  limit behavior only — true simultaneous-request concurrency is automated/API territory, already
  covered by `participant-limit-concurrency.test.ts`; see REG-002.)**
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-016 — Remove a participant requires confirmation
- **Module:** Admin / Participants | **Priority:** High | **Type:** Positive
- **Steps:** 1. Click **Remove** on an active participant. 2. Cancel the dialog. 3. Remove again,
  confirm.
- **Expected Result:** Confirmation dialog appears; cancel makes no change; confirmed removal
  takes effect and that creator becomes available to re-select via the "Assign" control.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-017 — Directly assign a participant, bypassing the application flow
- **Module:** Admin / Participants | **Priority:** Medium | **Type:** Positive
- **Steps:** 1. Use the "Assign" dropdown+button to add a creator directly, without them ever
  applying.
- **Expected Result:** Succeeds; the creator becomes an active participant with no corresponding
  application record required.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-018 — Add and edit a deliverable
- **Module:** Admin / Deliverables | **Priority:** High | **Type:** Positive
- **Steps:** 1. On a campaign (any status), add a deliverable with just a Title. 2. Edit it to add
  Description, Platform, Due date.
- **Expected Result:** Title alone (≥2 trimmed chars) is sufficient to save; deliverables can be
  added regardless of campaign status.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-019 — Submission review: Forward to Brand vs. Approve, depending on campaign setting
- **Module:** Admin / Submissions | **Priority:** Critical | **Type:** Positive
- **Preconditions:** One campaign requiring brand approval, one not
- **Steps:** 1. On the brand-approval campaign's submission, confirm the button reads "Forward
  to brand" (not "Approve"). 2. On the other campaign's submission, confirm "Approve" is offered
  directly.
- **Expected Result:** The available primary action correctly depends on
  `campaign.requiresBrandApproval`; "Request changes"/"Reject" are always available either way.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-020 — Submission review actions have no confirmation dialog (confirmed current behavior)
- **Module:** Admin / Submissions | **Priority:** Medium | **Type:** Negative
- **Steps:** 1. Click Forward/Approve/Request changes/Reject on a submission.
- **Expected Result:** Applies immediately, no confirmation step — same pattern as ADM-012/014.
  Record as current behavior.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-021 — Submission version history, Admin view
- **Module:** Admin / Submissions | **Priority:** Medium | **Type:** Positive
- **Preconditions:** A deliverable with 2+ submission versions
- **Steps:** 1. View the submission's version history as Admin.
- **Expected Result:** All versions visible with correct content per version, same as the
  creator's own view (CRE-019) but from the Admin's review perspective.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-022 — Campaign inquiries: search, filter, duplicate indicator
- **Module:** Admin / Campaign inquiries | **Priority:** High | **Type:** Positive
- **Preconditions:** Two public inquiries submitted with the same email (see PUB-025)
- **Steps:** 1. Go to `/app/admin/inquiries`. 2. Search by name/email/company. 3. Filter by
  status. 4. Locate the duplicate-looking inquiry.
- **Expected Result:** Search/filter work correctly; a "Possible duplicate" badge (with an alert
  icon) appears on an inquiry flagged as such.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-023 — Campaign inquiry detail: notes and status change
- **Module:** Admin / Campaign inquiries | **Priority:** Medium | **Type:** Positive
- **Steps:** 1. Open an inquiry's detail page. 2. Change its Status (NEW/REVIEWING/
  CONTACTED/ACCEPTED/DECLINED/CLOSED). 3. Add internal notes. 4. Save.
- **Expected Result:** Save button is disabled until a real change is made; status and notes
  persist after reload.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-024 — Accepting/updating an inquiry never creates a Brand or Campaign as a side effect
- **Module:** Admin / Campaign inquiries | **Priority:** High | **Type:** Negative
- **Steps:** 1. Set an inquiry's status to ACCEPTED. 2. Check the Brands list and Campaigns list.
- **Expected Result:** No new Brand account or Campaign record is auto-created — accepting an
  inquiry is purely a status change on the inquiry record itself; any resulting brand onboarding
  still requires a separate, explicit invitation (ADM-006).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-025 — Create and issue an invoice
- **Module:** Admin / Billing | **Priority:** Critical | **Type:** Positive
- **Steps:**
  1. Go to `/app/admin/billing/new`. 2. Select a Brand, optionally a Campaign, Currency, Issue
     date, Due date.
  3. Use a flat "Total amount" for one invoice; use itemized "Line items" (click "Add line item")
     for another.
  4. Save, then on the detail page click **"Issue invoice"**, cancel the confirm dialog, then
     confirm it.
- **Expected Result:** Both flat and itemized invoice creation succeed; cancel on the Issue
  dialog leaves status DRAFT (confirm via a fresh page load, not just the optimistic UI); confirm
  issues it, after which the brand can see it (BRD-020).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-026 — Void an invoice requires a reason
- **Module:** Admin / Billing | **Priority:** Medium | **Type:** Negative then Positive
- **Steps:** 1. On an issued invoice, click **Void**. 2. Attempt to submit with an empty/very
  short reason. 3. Enter a real reason (≥3 chars) and confirm.
- **Expected Result:** Short/empty reason is rejected; a valid reason succeeds and the invoice
  status becomes Void.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-027 — Verify a brand payment submission (regression — now requires confirmation)
- **Module:** Admin / Billing | **Priority:** Critical | **Type:** Positive
- **Preconditions:** A real payment-proof submission from Brand A (BRD-022)
- **Steps:**
  1. On the invoice detail page, click **"Verify payment"**.
  2. In the dialog titled **"Verify this payment?"**, confirm it identifies the submission (brand
     name, invoice number, claimed amount).
  3. Click **Cancel**; reload the page and confirm the invoice is still unpaid.
  4. Click "Verify payment" again, confirm.
- **Expected Result:** Cancel genuinely sends no request (confirmed via a reload, not just the
  dialog closing); confirming moves the invoice toward Paid/Partially paid based on the real sum
  of verified payments. **This confirmation dialog is the Task 6 fix — see REG-003.**
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-028 — Reject a brand payment submission (regression — now requires confirmation)
- **Module:** Admin / Billing | **Priority:** Critical | **Type:** Positive
- **Preconditions:** A second real payment-proof submission
- **Steps:**
  1. Click **"Reject"** on this submission.
  2. Confirm the dialog title **"Reject this payment?"** is visibly different wording from the
     Verify dialog (not just a relabeled identical dialog).
  3. Cancel, confirm invoice amount is untouched, then reject for real.
- **Expected Result:** Same cancel/confirm integrity as ADM-027; a rejected submission never
  affects the invoice's paid amount.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-029 — Record a direct payment with no prior submission
- **Module:** Admin / Billing | **Priority:** Medium | **Type:** Positive
- **Steps:** 1. On an invoice, use "Record direct payment" — fill Amount, Date received, Payment
  method, optional Reference/Notes.
- **Expected Result:** Succeeds and is clearly marked as admin-recorded (not attributed to a
  brand submission that never happened).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-030 — Configure bank instructions per currency
- **Module:** Admin / Billing | **Priority:** Medium | **Type:** Positive
- **Steps:** 1. Go to the Bank Instructions panel. 2. Add instructions for a currency: Bank
  country, Bank name, Account title, Account number, optional IBAN/SWIFT, optional additional
  instructions. 3. Save.
- **Expected Result:** Saves successfully; a Brand viewing an invoice in that currency now sees
  these real, admin-entered details (BRD-021) rather than "unavailable."
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-031 — Create a creator payment record (never implies a real transfer)
- **Module:** Admin / Creator payments | **Priority:** Critical | **Type:** Negative
- **Steps:** 1. Go to Payouts → "Payment records" tab. 2. Create a payment: Amount, Description,
  Currency. 3. Transition its status through PENDING → PROCESSING → PAID (or FAILED).
- **Expected Result:** Succeeds; at every step, no UI text anywhere implies a real bank transfer
  or blockchain transaction occurred — this is explicitly record-keeping only. The creator sees
  the result on their own Earnings page (CRE-021).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-032 — Referrals panel: view and revoke
- **Module:** Admin / Referrals | **Priority:** Medium | **Type:** Positive
- **Preconditions:** A redeemed referral from CRE-023
- **Steps:** 1. View the Referrals panel. 2. Click **Revoke** on an active referral, optionally
  with a reason.
- **Expected Result:** Revoked referral shows the stored reason in place of action controls; no
  status filter control exists on this panel (confirm this is genuinely absent, not just hard to
  find).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-033 — Admin wallet view is strictly read-only
- **Module:** Admin / Wallets | **Priority:** High | **Type:** Security/Negative
- **Steps:** 1. Go to Payouts → "Creator wallets" tab. 2. Attempt to find any edit, verify, or
  delete control for a listed wallet.
- **Expected Result:** No mutation control of any kind exists here — address, network, primary
  flag, and verification status (always Unverified) are shown for reference only.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-034 — Audit log: filter and entry detail
- **Module:** Admin / Audit log | **Priority:** High | **Type:** Positive
- **Preconditions:** Several of the above actions already performed, so real audit entries exist
- **Steps:** 1. Go to `/app/admin/audit-log`. 2. Filter by action type. 3. Inspect several
  entries' detail lines.
- **Expected Result:** Entries correctly reflect actions performed earlier in this test pass
  (e.g. ADM-005's deactivation, ADM-007's revocation); filtering narrows the list correctly; the
  page offers no write/undo action anywhere — read-only by design.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-035 — Admin change-password
- **Module:** Admin / Account | **Priority:** Medium | **Type:** Positive
- **Steps:** 1. Go to `/app/admin/account`. 2. Fill Current password (wrong), New, Confirm new —
  submit. 3. Repeat with the correct current password.
- **Expected Result:** Wrong current password is rejected with a clear error; correct one
  succeeds.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-036 — Pagination and loading/empty/error states across list pages
- **Module:** Admin / General reliability | **Priority:** Medium | **Type:** Positive
- **Steps:** 1. On Creators, Brands, Campaigns, and Inquiries lists, exercise pagination (if
  enough records exist), and observe the loading skeleton on first load.
- **Expected Result:** Pagination is consistent and correct across all four; a loading indicator
  (skeleton, not a blank screen) shows briefly on first load; an empty-filter result shows a
  clear "no results" state, not an error.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### ADM-037 — `requirePermission()` dead scaffold has no visible effect (informational)
- **Module:** Admin / Permissions model | **Priority:** Low | **Type:** Negative
- **Steps:** 1. As the one seeded Admin account, confirm access to every admin page/action in
  this section is uniformly available (no page silently restricted).
- **Expected Result:** Confirms the current single-tier admin permission model — every admin
  action is available to any Admin account; there is no partially-restricted "admin" role
  observable in this environment. This is expected, documented behavior, not a gap to report.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

---

## H. Cross-Portal End-to-End Workflows

**These scenarios involve multiple accounts across multiple portals. Each must be followed in
exact order. None of these have been executed as part of writing this plan — they are a plan for
a human to follow, not a report of results.**

#### XPT-001 — Public campaign inquiry → Admin reviews and updates status
- **Participants:** Anonymous visitor, Admin
- **Priority:** Critical
- **Steps:**
  1. *(Anonymous)* Go to `/start-campaign`, fill the form with distinctive, memorable values
     (e.g. company name "QA-XPT001-Test"), submit. Note the returned reference ID.
  2. *(Admin)* Sign in, go to `/app/admin/inquiries`, search for "QA-XPT001-Test".
  3. *(Admin)* Open its detail page, confirm every field matches exactly what was submitted.
  4. *(Admin)* Change status to REVIEWING, add a note, save.
  5. *(Anonymous, new session)* Confirm there is no way for the public submitter to see this
     status change anywhere (no public lookup page exists).
- **Expected state changes:** A new `CampaignInquiry` row with status progressing NEW →
  REVIEWING; no Brand/Campaign record created as a side effect (ADM-024).
- **Negative scenario:** Submit with a tripped honeypot (PUB-027) and confirm it never appears in
  the Admin inquiries list at all.
- **Cleanup:** None required — leaving a test inquiry in REVIEWING status does not block
  repeating this workflow with a new distinctive company name.

#### XPT-002 — Admin invites Brand → Brand accepts and creates account
- **Participants:** Admin, prospective Brand user
- **Priority:** Critical
- **Steps:**
  1. *(Admin)* Create an invitation (ADM-006) with a distinctive company name
     "QA-XPT002-Brand". Copy the link.
  2. *(New browser/incognito context, as the "Brand")* Open the link, confirm the company name
     matches, set a password, activate.
  3. *(Brand)* Confirm landing on `/app/brand`.
  4. *(Brand)* Log out, log back in with the chosen credentials (BRD-001).
  5. *(Admin)* Confirm the invitation now shows status Accepted, and the new Brand account
     appears in the Brands list.
- **Expected state changes:** New `User`+`BrandProfile` created only after acceptance, never at
  invitation-creation time; invitation status PENDING → ACCEPTED.
- **Negative scenarios:** Repeat with an expired invitation (BRD-002), a revoked one (BRD-003),
  and a reuse attempt on an already-accepted link (BRD-004) — each must fail with the same generic
  message.
- **Cleanup:** None required — each run should use a fresh distinctive company/email to avoid
  colliding with a previous run's test Brand account.

#### XPT-003 — Brand campaign draft → Admin review and approval → activation
- **Participants:** Brand A, Admin
- **Priority:** Critical
- **Steps:**
  1. *(Brand A)* Create a campaign draft titled "QA-XPT003-Campaign", fill objective/description,
     select a platform, add one deliverable (BRD-008/009).
  2. *(Brand A)* Submit for review (BRD-010).
  3. *(Admin)* Find it in Campaigns (filter by pending review), open it.
  4. *(Admin)* **Attempt to activate it now — confirm this is blocked** (ADM-010) with the exact
     "review has not been approved" error.
  5. *(Admin)* Approve the review.
  6. *(Brand A)* Confirm the review-controls message now reflects Approved, and still no
     activation control is available to the Brand (BRD-013).
  7. *(Admin)* Activate the campaign via lifecycle controls.
  8. *(Brand A)* Confirm the campaign now shows status Active.
- **Expected state changes:** `reviewStatus`: DRAFT → PENDING_REVIEW → APPROVED (independent of)
  `status`: DRAFT → ACTIVE (only after step 7).
- **Negative scenario:** Repeat steps 1–3 but have Admin **Reject** instead of approve; confirm
  activation remains blocked permanently for that review cycle (BRD-014), and separately confirm
  an Admin-created campaign with no review at all can be activated immediately with no such gate
  (ADM-009).
- **Cleanup:** None required beyond using a distinctive campaign title per run.

#### XPT-004 — Creator applies → Admin accepts → Creator sees participation
- **Participants:** Creator A, Admin
- **Priority:** Critical
- **Steps:**
  1. *(Creator A)* On the now-active "QA-XPT003-Campaign" (or any other active campaign), click
     Apply, submit (CRE-009). **Confirm the success acknowledgment is visible and dismissible,
     not yanked away before you can read it or click Done** — this is REG-003.
  2. *(Admin)* Go to the campaign's Applications tab, find Creator A's application, click Accept.
  3. *(Creator A)* Reload; confirm an in-app notification appeared (CRE-030) and the application
     status shows Accepted; confirm deliverables are now visible under participation (CRE-015).
- **Expected state changes:** `CampaignApplication.status`: PENDING → ACCEPTED;
  `CampaignParticipant` row created with status ACTIVE.
- **Negative scenarios:** Have Admin **Reject** a different application instead, and confirm no
  participant record is created, and (CRE-011) that creator can never re-apply to that same
  campaign again afterward. Also confirm a second application attempt by the same creator to the
  same campaign is blocked before any Admin action at all (CRE-010).
- **Cleanup:** Use a fresh campaign per full run if you intend to test the reapplication-block
  negative scenario, since it's permanent once triggered.

#### XPT-005 — Creator submits content → Admin reviews → forwarded to Brand → Brand approves/rejects
- **Participants:** Creator A, Admin, Brand A
- **Priority:** Critical
- **Preconditions:** This requires a campaign with `requiresBrandApproval` enabled — confirm this
  setting when drafting the campaign in XPT-003, or use a different Admin-created campaign with
  it explicitly set.
- **Steps:**
  1. *(Creator A, now an active participant per XPT-004)* Submit content for a deliverable
     (CRE-016): a post URL and platform.
  2. *(Admin)* Go to Submissions tab, find it, click **"Forward to brand"** (confirm this is the
     label shown, not "Approve", since brand approval is required — ADM-019).
  3. *(Brand A)* Open the campaign, click the **Submissions tab explicitly** (BRD-015 — it is not
     visible by default), find the forwarded submission, confirm it shows "Forwarded to you —
     your decision is needed."
  4. *(Brand A)* Click **Approve**.
  5. *(Creator A)* Reload the deliverable; confirm the status reflects Approved and the review
     history shows an entry attributed to "Brand".
- **Expected state changes:** `Submission.status`: SUBMITTED → ADMIN_REVIEW → BRAND_REVIEW →
  APPROVED. A `SubmissionReview` row exists for the Brand's decision.
- **Negative scenario:** Repeat with Brand clicking **Reject** or **Request changes** instead; for
  "Request changes", confirm the Creator can resubmit (CRE-018) and the version history correctly
  tracks both attempts.
- **Cleanup:** A new deliverable/submission is needed per full repeat, since a decided submission
  doesn't revert.

#### XPT-006 — Brand uploads payment evidence → Admin verifies or rejects
- **Participants:** Brand A, Admin
- **Priority:** Critical
- **Steps:**
  1. *(Admin)* Create and issue an invoice to Brand A for a distinctive amount, e.g. $123.45
     (ADM-025).
  2. *(Brand A)* Open the invoice, fill and submit payment proof with a real JPG/PNG/PDF file
     (BRD-022).
  3. *(Admin)* Open the invoice detail page, find the submission, click **"Verify payment"**,
     cancel the confirmation dialog first, reload to confirm nothing changed (ADM-027), then
     verify for real.
  4. *(Brand A)* Reload; confirm the invoice status moved toward Paid and the outstanding balance
     reflects the real verified amount.
- **Expected state changes:** `PaymentSubmission.status` → VERIFIED; a new `IncomingPayment` row
  created inside the same transaction as the status recalculation; `Invoice.status` recomputed
  live from the true sum of verified payments (never incremented blindly).
- **Negative scenario:** Submit a second payment-evidence file that is not actually a valid
  JPG/PNG/PDF (wrong magic bytes) and confirm it's rejected before ever reaching Admin (BRD-023);
  separately, have Admin **Reject** a genuine submission and confirm the invoice's paid amount is
  completely unaffected (ADM-028).
- **Cleanup:** Each run should use a fresh invoice to keep the amounts traceable.

#### XPT-007 — Admin records a Creator payment → Creator sees updated Earnings
- **Participants:** Admin, Creator A
- **Priority:** Critical
- **Steps:**
  1. *(Admin)* Go to Payouts, create a payment record for Creator A with a distinctive amount,
     e.g. $67.89, description "QA-XPT007-Payment" (ADM-031).
  2. *(Creator A)* Go to Earnings, confirm the exact amount and description appear, with a status
     badge.
  3. *(Admin)* Transition the payment's status, e.g. PENDING → PROCESSING → PAID.
  4. *(Creator A)* Reload; confirm the status badge updates accordingly.
- **Expected state changes:** A `Payment` row created, owned by Creator A, with no link
  whatsoever to any campaign budget figure (confirm no campaign's `budgetAmount` changes as a side
  effect) and no automatic transfer action triggered anywhere.
- **Negative scenario:** Confirm Creator B never sees this payment record under any circumstance
  (cross-creator isolation — see SEC-xxx).
- **Cleanup:** None required.

---

## I. Security, Permissions, and Data Isolation

**This section covers manual browser-observable checks only. It does not constitute a
penetration test, a code-level security audit, or any specialist security assessment — those
require different tooling and expertise than a browser and its built-in developer tools.**

#### SEC-001 — Anonymous access to every protected portal root
- **Module:** Security / Access control | **Priority:** Critical | **Type:** Security
- **Steps:** 1. Signed out, navigate to `/app/creator`, `/app/brand`, `/app/admin` in turn.
- **Expected Result:** Each redirects to `/login`; none render any real portal content, even
  briefly, before redirecting.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### SEC-002 — Wrong-role access to every other role's routes
- **Module:** Security / Access control | **Priority:** Critical | **Type:** Security
- **Steps:** Signed in as each of Creator A, Brand A, and Admin in turn, attempt to access both
  other role-trees' portal roots directly by URL.
- **Expected Result:** Every cross-role attempt redirects to `/app/unauthorized`; this is a
  frontend convenience — see SEC-005 for the server-side confirmation this isn't just a UI mask.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### SEC-003 — Direct URL access to another Creator's detail/record pages
- **Module:** Security / Creator isolation | **Priority:** Critical | **Type:** Security
- **Account/Role:** Creator B
- **Steps:** 1. As Creator B, attempt to view Creator A's application, participation, submission,
  payment, or wallet records via any guessable/known id in the URL.
- **Expected Result:** Every attempt is denied (404, not data belonging to another creator);
  Creator B's own equivalent lists never include Creator A's records either.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### SEC-004 — Direct URL access to another Brand's data (cross-reference BRD-026/027)
- **Module:** Security / Brand isolation | **Priority:** Critical | **Type:** Security
- **Steps:** Execute BRD-026 and BRD-027 if not already done in this pass; record results here as
  well for the consolidated security view.
- **Expected Result:** Same as BRD-026/027.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### SEC-005 — Backend independently rejects a wrong-role session, not just the UI guard
- **Module:** Security / Access control | **Priority:** High | **Type:** Security
- **Preconditions:** Comfortable using browser devtools to issue a direct API request (e.g. via
  the Network tab's "Copy as fetch" + Console, or a REST client using the browser's own session
  cookie)
- **Steps:** 1. While signed in as Creator A, issue a direct request to an Admin-only API
  endpoint (e.g. the creators-search endpoint).
- **Expected Result:** The backend itself returns 403 — this must hold even if the frontend route
  guard were somehow bypassed, confirming the guard is a UI convenience, not the real security
  boundary.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### SEC-006 — Unauthorized record modification attempt
- **Module:** Security / Authorization | **Priority:** High | **Type:** Security
- **Steps:** 1. As Creator B, attempt (via devtools-constructed request) to PATCH Creator A's
  profile using Creator A's known profile id.
- **Expected Result:** Denied — every mutation endpoint scopes to the authenticated session's own
  record, never trusting an id in the request to select whose data to modify.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### SEC-007 — Session expiry and logout invalidate access immediately
- **Module:** Security / Session | **Priority:** High | **Type:** Security
- **Steps:** 1. Sign in. 2. Log out. 3. Use the browser's Back button to return to a
  previously-loaded authenticated page.
- **Expected Result:** The stale page may flash cached content but any subsequent data
  request/navigation correctly redirects to `/login` — logout is a real server-side session
  destruction, not just a client-side flag.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### SEC-008 — Deactivated account's existing session is rejected on the very next request
- **Module:** Security / Session | **Priority:** Critical | **Type:** Security
- **Preconditions:** Two browser sessions — one as Admin, one already signed in as Creator B
- **Steps:** 1. With Creator B's session already open and active in one browser, have Admin
  deactivate Creator B's account in the other. 2. In Creator B's still-open browser, navigate to
  any page or trigger any data refresh.
- **Expected Result:** The already-logged-in session is rejected on its very next request — this
  is the specific benefit of session-based (not JWT) auth: deactivation takes effect without
  waiting for a token to expire.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### SEC-009 — CSRF-sensitive state-changing action without a valid token (API inspection required)
- **Module:** Security / CSRF | **Priority:** Medium | **Type:** Security — **requires API
  inspection, not a pure browser-click check**
- **Preconditions:** Comfortable constructing a raw request (devtools/REST client) that omits or
  corrupts the CSRF header/cookie pairing
- **Steps:** 1. Issue a state-changing request (e.g. profile update) with a missing or mismatched
  CSRF token.
- **Expected Result:** Rejected. **This case is explicitly separated from pure browser-click
  testing** — normal UI interaction always sends a valid token automatically, so this can only be
  meaningfully tested by deliberately malforming the request.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### SEC-010 — Payment evidence file access without authorization
- **Module:** Security / File access | **Priority:** Critical | **Type:** Security
- **Steps:** 1. As Brand A, upload payment evidence (BRD-022), note the resulting file's access
  URL if visible in devtools. 2. As Brand B, attempt to access that same URL directly.
- **Expected Result:** Denied — evidence files are served only through an authenticated,
  ownership-checked streaming route, never a guessable public static path; the response should
  force a download (`Content-Disposition: attachment`), never render inline.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### SEC-011 — Payment evidence ownership holds for Admin vs. Brand views too
- **Module:** Security / File access | **Priority:** Medium | **Type:** Security
- **Steps:** 1. Confirm Admin can view any brand's evidence (by design — Admin reviews all of
  them). 2. Confirm a Brand can only ever view its own.
- **Expected Result:** Admin's broader access is intentional and role-scoped, not a loophole;
  Brand's access remains strictly self-scoped regardless.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### SEC-012 — Invitation token is never exposed in page metadata or logs visible to the browser
- **Module:** Security / Invitation tokens | **Priority:** Medium | **Type:** Security
- **Steps:** 1. Open a valid invitation link. 2. Inspect the page's `<title>`, meta tags, and any
  visible page source for the raw token value.
- **Expected Result:** The token never appears anywhere in page metadata (title/description/OG
  tags) — only in the URL itself, which the user already has.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### SEC-013 — Input validation against unsafe content (script injection attempt)
- **Module:** Security / Input validation | **Priority:** Medium | **Type:** Security
- **Steps:** 1. In any free-text field (e.g. campaign description, submission caption, inquiry
  details), enter a harmless script-tag-like string, e.g. `<script>alert(1)</script>`. 2. Save,
  then view it rendered back wherever it's displayed (including in a different role's view, e.g.
  Admin viewing a creator's submitted caption).
- **Expected Result:** The string is displayed as literal text, never executed as a script —
  confirms text is rendered safely (React's default escaping), not inserted via
  `dangerouslySetInnerHTML` or equivalent.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### SEC-014 — Error responses never leak internal implementation detail
- **Module:** Security / Error handling | **Priority:** Low | **Type:** Security
- **Steps:** 1. Trigger a generic server error if practical (e.g. a malformed request via
  devtools). 2. Inspect the response body.
- **Expected Result:** A generic error message only — no stack trace, no SQL fragment, no
  internal file path, assuming the environment is running in its production-equivalent
  configuration.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

---

## J. Forms, Reliability, and Error Handling

#### REL-001 — Required-field enforcement is consistent across all major forms
- **Module:** Reliability / Forms | **Priority:** High | **Type:** Negative
- **Steps:** Attempt to submit each of these forms fully empty: Start Campaign, Login, Join,
  Brand campaign draft (title only required), Add Wallet, Submit Payment Proof, Create Invoice,
  Create Campaign Payment.
- **Expected Result:** Each form blocks submission client-side on its genuinely required fields
  only, with a clear inline indication of what's missing.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### REL-002 — Optional fields never block submission when left blank
- **Module:** Reliability / Forms | **Priority:** Medium | **Type:** Positive
- **Steps:** On each form in REL-001, fill only the required fields, leaving every optional field
  blank, and submit.
- **Expected Result:** Succeeds in every case.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### REL-003 — Double-click / repeated-click protection on submit buttons
- **Module:** Reliability / Forms | **Priority:** High | **Type:** Negative
- **Steps:** On at least 3 different forms/actions across different portals (e.g. Start Campaign
  submit, Apply-to-campaign submit, Admin Verify-payment confirm), double-click the submit/confirm
  button rapidly.
- **Expected Result:** Exactly one request is sent in each case — the button disables itself (and
  typically shows a loading spinner) immediately on first click, preventing a second.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### REL-004 — Loading indicators appear during real async work
- **Module:** Reliability / UX | **Priority:** Medium | **Type:** Positive
- **Steps:** On a slower connection (devtools network throttling), observe list pages, detail
  pages, and form submissions loading.
- **Expected Result:** A skeleton/spinner is shown while loading — never a blank white flash or
  an indefinitely frozen-looking button.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### REL-005 — Server/network error recovery and retry
- **Module:** Reliability / Error handling | **Priority:** High | **Type:** Negative
- **Steps:** On at least 3 list pages across different portals, force a load failure (stop the
  backend briefly or block the request via devtools), confirm the error state, restore the
  backend, click Retry.
- **Expected Result:** A clear "Couldn't load..." message with a Retry button appears, not a
  crash or endless spinner; Retry succeeds once the underlying issue is resolved.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### REL-006 — Known gap: several Admin pages still lack this retry pattern (confirm current status)
- **Module:** Reliability / Error handling | **Priority:** Medium | **Type:** Negative
- **Steps:** Force a load failure specifically on `admin-campaigns-page`, `admin-campaign-detail-
  page`, `admin-campaign-edit-page`, and the Social Metrics review panel.
- **Expected Result (documenting actual current behavior per existing audit evidence — verify it
  still holds rather than assuming it's since been fixed):** these four were last confirmed to
  have no `.catch()` at all on their page-level data fetch, unlike the retry-capable pattern used
  elsewhere in the Admin portal. Record whether this is still the case.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### REL-007 — Form values are preserved after a failed submission
- **Module:** Reliability / Forms | **Priority:** High | **Type:** Negative
- **Steps:** Cross-reference PUB-028 and BRD-024; additionally test this on the Brand campaign
  draft form and the Admin invoice-creation form.
- **Expected Result:** Entered values remain in the form after a failed submit, across all forms
  tested.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### REL-008 — Empty states are informative, not blank
- **Module:** Reliability / UX | **Priority:** Medium | **Type:** Positive
- **Steps:** Visit each of: Creator Earnings (no payments), Creator Referrals (none redeemed),
  Admin Inquiries (filtered to a status with zero matches), Admin Audit Log (filtered to an
  action type with zero matches).
- **Expected Result:** Each shows a specific, helpful empty-state message — never a literal blank
  area with no explanation.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### REL-009 — Stale data refresh after a background action
- **Module:** Reliability / Data freshness | **Priority:** Medium | **Type:** Positive
- **Steps:** With a page open and idle (e.g. Creator's campaign detail page), have an Admin
  change related state in another session (e.g. accept the application), then interact with the
  original page (e.g. trigger any action that causes a refetch) without a manual reload.
- **Expected Result:** The page's own independent background refresh (where one exists, e.g.
  `refreshRelationship()`) picks up the change without requiring a full manual reload; confirm
  this doesn't come at the cost of the acknowledgment-race regression (REG-003).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### REL-010 — Confirmation dialogs: cancel always sends no request
- **Module:** Reliability / Confirmation dialogs | **Priority:** Critical | **Type:** Negative
- **Steps:** Across every confirmation dialog identified in this plan (Admin deactivate/
  reactivate, invitation revoke, invoice issue, payment verify/reject, participant remove,
  referral revoke, wallet remove, campaign lifecycle transitions), click Cancel and then verify
  (via a fresh page reload or API check, not just the dialog closing) that no change occurred.
- **Expected Result:** Zero exceptions — cancel never results in a persisted change anywhere in
  the application.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### REL-011 — Pagination boundaries
- **Module:** Reliability / Pagination | **Priority:** Low | **Type:** Boundary
- **Steps:** On any paginated list, navigate to the first page (confirm "Previous" is
  disabled/absent) and the last page (confirm "Next" is disabled/absent).
- **Expected Result:** No way to navigate past either boundary; no empty "page beyond the end"
  state is reachable through the UI.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

---

## K. UI, Usability, Accessibility, and Responsive Testing

**Viewport matrix** (test at each of these; the automated Playwright suite already covers 4 of
these — 375×812, 390×844, 768×1024, 1280×800 — on a representative subset of pages, so this
manual pass should prioritize the viewports the automated suite does *not* already cover, and
treat the 4 shared ones as a lighter confirmation pass):

| Width × Height | Already in automated suite? |
|---|---|
| 320 × 720 | No — manual-only |
| 375 × 812 | Yes (mobileSmall) |
| 390 × 844 | Yes (mobileLarge) |
| 640 × 800 | No — manual-only |
| 768 × 1024 | Yes (tablet) |
| 1024 × 768 | No — manual-only |
| 1150 × 800 | No — manual-only |
| 1280 × 800 | Yes (desktop) |
| 1440 × 900 | No — manual-only (this is Playwright's own *default* run viewport, but not part of
  its explicit responsive-matrix test) |

**Representative pages to test at each viewport:** Homepage, Start Campaign form, Login, one
Creator page with a table/list (Campaigns — Discover tab), one Creator page with a dialog (Apply
dialog), one Admin page with a data table (Creators list), one Admin page with tabs (Campaign
detail), one Brand billing page with a file upload (Billing detail / Submit Payment Proof).
**This is representative sampling, not exhaustive** — not every one of the ~30 portal pages needs
checking at every viewport; the pages above were chosen because they each exercise a different
UI pattern (form, list/table, dialog, tabs, file input).

#### UI-001 — No horizontal scrolling/overflow at any matrix viewport
- **Module:** UI / Responsive | **Priority:** High | **Type:** Visual
- **Steps:** At each viewport in the matrix, load each representative page and check for any
  horizontal scrollbar or content clipped off the right edge.
- **Expected Result:** No horizontal overflow at any combination.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### UI-002 — Navigation remains usable at every viewport
- **Module:** UI / Responsive | **Priority:** High | **Type:** Visual
- **Steps:** At each viewport, confirm the correct navigation pattern is shown: public hamburger
  below `xl` (~1280px), portal mobile-drawer toggle ("Open navigation menu") below `lg` (~1024px),
  full nav above those breakpoints.
- **Expected Result:** The nav pattern transition happens at the documented breakpoints, with no
  viewport width where navigation becomes unusable or missing entirely.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### UI-003 — Forms and dialogs remain usable at narrow viewports
- **Module:** UI / Responsive | **Priority:** High | **Type:** Visual
- **Steps:** At 320×720 and 375×812, open the Start Campaign form and the Apply-to-campaign
  dialog; attempt to fill and submit each.
- **Expected Result:** All fields are reachable and legible; dialog doesn't overflow the viewport
  or clip its own submit button.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### UI-004 — Tables/cards reflow sensibly at narrow viewports
- **Module:** UI / Responsive | **Priority:** Medium | **Type:** Visual
- **Steps:** At 320×720 and 640×800, view the Admin Creators list and the Creator Campaigns
  Discover grid.
- **Expected Result:** Content reflows into a readable single/narrow-column layout rather than
  compressing an unreadably small table.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### UI-005 — Modals and dropdowns position correctly at all viewports
- **Module:** UI / Responsive | **Priority:** Medium | **Type:** Visual
- **Steps:** At 1024×768 and 1150×800, open a `ConfirmDialog` and the notification-bell dropdown.
- **Expected Result:** Both remain fully on-screen and centered/anchored sensibly, not clipped by
  the viewport edge.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### UI-006 — Mobile nav scroll-lock and touch target sizes
- **Module:** UI / Mobile usability | **Priority:** Medium | **Type:** Usability
- **Steps:** At 375×812, open the public mobile drawer and the portal mobile drawer; attempt to
  scroll the page behind each; tap-test each nav item and button for a comfortably sized touch
  target.
- **Expected Result:** Background scroll is locked while either drawer is open; interactive
  elements are large enough to tap accurately without misfires.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### UI-007 — Text wrapping and clipping with long content
- **Module:** UI / Visual | **Priority:** Low | **Type:** Visual
- **Steps:** Create a campaign with a very long title and a creator with a very long display
  name; view both in list and card contexts at 320×720 and 1440×900.
- **Expected Result:** Long text wraps or truncates gracefully (e.g. with an ellipsis), never
  breaking the layout or overlapping adjacent elements.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### UI-008 — Loading and error layouts don't break at narrow viewports
- **Module:** UI / Responsive | **Priority:** Low | **Type:** Visual
- **Steps:** At 320×720, force a loading skeleton and an error+retry state on a list page.
- **Expected Result:** Both render cleanly within the narrow viewport, no overflow.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### UI-009 — Keyboard navigation through a representative form
- **Module:** UI / Accessibility | **Priority:** Medium | **Type:** Usability
- **Steps:** Using only Tab/Shift+Tab/Enter/Space (no mouse), complete the Start Campaign form
  end to end, including the Budget range select.
- **Expected Result:** Every field and the submit button are reachable in a logical order purely
  via keyboard; the select can be opened and an option chosen without a mouse.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### UI-010 — Focus visibility
- **Module:** UI / Accessibility | **Priority:** Medium | **Type:** Usability
- **Steps:** Tab through the homepage navbar, then through an admin form, observing the focus
  indicator on each focused element.
- **Expected Result:** A clearly visible focus outline (the app defines a global
  `:focus-visible` ring) appears on every interactive element as it receives keyboard focus — not
  just a subtle or invisible change.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### UI-011 — Password visibility toggle
- **Module:** UI / Accessibility | **Priority:** Medium | **Type:** Usability
- **Steps:** On Login, type a password, click the show/hide toggle; on Accept-Invite (two password
  fields), confirm each field's toggle operates independently.
- **Expected Result:** Toggle button's accessible label changes between "Show password" and "Hide
  password"; toggling one field's visibility never affects the other field on the same page.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### UI-012 — Reduced-motion preference is respected
- **Module:** UI / Accessibility | **Priority:** Low | **Type:** Usability
- **Steps:** In Chrome DevTools, Rendering tab, set "Emulate CSS media feature
  prefers-reduced-motion: reduce". Reload the homepage and navigate via section-scroll links.
- **Expected Result:** Scrolling becomes instant rather than smoothly animated; decorative
  fade-in/float/glow animations stop; loading spinners and skeleton-pulse animations **continue**
  to animate (these convey real state, not decoration — confirm this distinction holds, not a
  blanket "everything stops").
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### UI-013 — Light and dark theme toggle
- **Module:** UI / Theming | **Priority:** Medium | **Type:** Visual
- **Steps:** Use the theme toggle (confirm its accessible label changes between "Switch to light
  mode"/"Switch to dark mode"); confirm the choice persists after a page reload; confirm the
  default (on first-ever visit, no stored preference) is dark.
- **Expected Result:** Toggle works, persists via `localStorage`, correct default; no
  flash-of-wrong-theme on reload.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### UI-014 — Status-color badge contrast in both themes (general spot-check)
- **Module:** UI / Visual | **Priority:** Low | **Type:** Visual
- **Steps:** In both light and dark theme, view a representative set of status badges (campaign
  status, application status, submission status, invoice status, wallet verification status)
  side by side.
- **Expected Result:** Every badge's text remains comfortably legible against its background in
  both themes — this is a general spot-check across status-color usage, not a report against one
  specific previously-confirmed defect (no such specific "accent-violet contrast" defect was
  found in any existing audit document during this plan's preparation — if one is found during
  execution, record it fresh with its own evidence).
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

---

## L. Regression Test Cases

#### REG-001 — Brand-authored campaign activation approval guard
- **Module:** Regression / Campaign approval | **Priority:** Critical | **Type:** Security
- **Evidence:** `backend/src/modules/campaigns/campaigns.service.ts` — activation is blocked with
  409 "This campaign's review has not been approved, so it cannot be activated." unless
  `reviewStatus === "APPROVED"` or the campaign was Admin-created (`reviewStatus === null`).
- **Manual verification:** Execute ADM-010 (blocked before approval) and ADM-009 (unrestricted
  for Admin-created campaigns) and XPT-003 in full.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### REG-002 — Participant-limit concurrency protection
- **Module:** Regression / Participant limits | **Priority:** High | **Type:** Boundary
- **Evidence:** `applications.service.ts` — a `SELECT ... FOR UPDATE` row lock on the campaign,
  taken inside the same transaction as the participant count-check and insert, closes the
  original race window.
- **Manual verification:** Execute ADM-015 — confirm the *visible* limit is never exceeded
  through normal sequential clicking. **True simultaneous-request concurrency cannot be
  manually verified by a single human clicking a mouse** — that remains the automated suite's
  job (`backend/tests/participant-limit-concurrency.test.ts`); this manual case only confirms
  the limit's visible, sequential behavior is correct.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### REG-003 — Admin payment Verify/Reject confirmation dialogs
- **Module:** Regression / Admin confirmation | **Priority:** Critical | **Type:** Positive
- **Evidence:** `src/features/billing/components/admin-submissions-panel.tsx` — both actions now
  route through a `ConfirmDialog` with distinct titles ("Verify this payment?"/"Reject this
  payment?"), added in response to a previously-confirmed gap where both fired immediately with
  no confirmation step.
- **Manual verification:** Execute ADM-027 and ADM-028 in full, including the cancel-then-reload
  check.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### REG-004 — Creator application success-acknowledgment race
- **Module:** Regression / Creator application UX | **Priority:** High | **Type:** Positive
- **Evidence:** `creator-apply-dialog.tsx`'s `hasAppliedThisSession` state and
  `creator-campaign-detail-page.tsx`'s `alreadyApplied` prop — previously, the parent page's own
  background refresh of "my applications" could unmount the dialog (and its success message)
  before the creator ever saw or dismissed it; this is fixed so the dialog survives until
  explicitly dismissed.
- **Manual verification:** Execute CRE-009 carefully, specifically watching whether the success
  view remains visible long enough to read and click "Done" yourself, without it disappearing on
  its own.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### REG-005 — Public campaign inquiry error handling and accurate success state
- **Module:** Regression / Public form reliability | **Priority:** High | **Type:** Positive
- **Evidence:** The inquiry form only shows success after a genuine, server-confirmed response
  containing a real inquiry id — a 200 response missing that id is treated as a failure, not a
  false success.
- **Manual verification:** Execute PUB-024 and PUB-028.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### REG-006 — Public navigation links and responsive drawer
- **Module:** Regression / Public navigation | **Priority:** Medium | **Type:** Positive
- **Evidence:** Mobile nav built on Radix `Dialog` primitive, giving Escape-close and
  scroll-lock "for free."
- **Manual verification:** Execute PUB-014.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### REG-007 — Reduced-motion handling
- **Module:** Regression / Accessibility | **Priority:** Low | **Type:** Positive
- **Evidence:** Global `prefers-reduced-motion` media query in `globals.css`, deliberately
  excluding loading/skeleton animations from being disabled.
- **Manual verification:** Execute UI-012.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### REG-008 — Password visibility controls
- **Module:** Regression / Forms | **Priority:** Low | **Type:** Positive
- **Evidence:** Shared `PasswordInput` component with a dynamic, correctly-labeled show/hide
  toggle, used consistently across Login/Register/Accept-Invite/Change-Password.
- **Manual verification:** Execute UI-011.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### REG-009 — Expired invitation navigation
- **Module:** Regression / Invitation lifecycle | **Priority:** High | **Type:** Negative
- **Evidence:** Expired/revoked/reused invitations all converge on the same generic
  invalid/expired page, never a crash or a detail leak.
- **Manual verification:** Execute BRD-002, BRD-003, BRD-004, BRD-005.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### REG-010 — Legacy Projects/Creators redirects
- **Module:** Regression / Public routing | **Priority:** Medium | **Type:** Positive
- **Evidence:** `legacy-section-redirect.tsx` replaces the old standalone directory routes with a
  `replace`-navigation redirect to the corresponding, honest homepage section.
- **Manual verification:** Execute PUB-016, PUB-017, PUB-018.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### REG-011 — Error boundary
- **Module:** Regression / Error handling | **Priority:** Medium | **Type:** Negative
- **Evidence:** `ErrorBoundary` applied at three nesting levels, with a real, non-router-dependent
  fallback action.
- **Manual verification:** Execute PUB-031.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

#### REG-012 — Admin refresh/error-recovery improvements
- **Module:** Regression / Admin reliability | **Priority:** Medium | **Type:** Positive/Negative
- **Evidence:** A documented retry-able-error pattern (`hasError`/`isRetrying`/`EmptyState`) was
  rolled out to most Admin list/detail pages; as of the last recorded audit, four specific pages
  (Campaigns list/detail/edit, Social Metrics panel) still lacked it.
- **Manual verification:** Execute REL-005 (pages that should have it) and REL-006 (pages
  previously confirmed not to) — report current status for each rather than assuming either is
  still accurate without checking.
- **Actual Result:** _____ | **Status:** NOT TESTED | **Evidence:** _____ | **Notes:** _____

---

## M. Execution Tracking and Defect Reporting

### Test execution summary (fill in during/after execution — all zero/NOT TESTED now)

| Category | Total Cases | NOT TESTED | PASS | FAIL | BLOCKED | NOT APPLICABLE |
|---|---:|---:|---:|---:|---:|---:|
| Public (PUB) | 32 | 32 | 0 | 0 | 0 | 0 |
| Creator (CRE) | 36 | 36 | 0 | 0 | 0 | 0 |
| Brand (BRD) | 29 | 29 | 0 | 0 | 0 | 0 |
| Admin (ADM) | 37 | 37 | 0 | 0 | 0 | 0 |
| Cross-portal (XPT) | 7 | 7 | 0 | 0 | 0 | 0 |
| Security (SEC) | 14 | 14 | 0 | 0 | 0 | 0 |
| Reliability (REL) | 11 | 11 | 0 | 0 | 0 | 0 |
| UI/Responsive (UI) | 14 | 14 | 0 | 0 | 0 | 0 |
| Regression (REG) | 12 | 12 | 0 | 0 | 0 | 0 |
| **Total** | **192** | **192** | **0** | **0** | **0** | **0** |

### Portal-wise progress tracking
Track each portal's % complete as `(PASS + FAIL + BLOCKED + NOT APPLICABLE) / Total` for that
portal's cases. At document creation time, every portal is at 0%.

### Critical workflow progress
Track XPT-001 through XPT-007 individually — each is "complete" only once every step in its
numbered sequence (including its negative scenario) has a recorded result, not just the happy
path.

### Failed/blocked case register
| Test ID | Title | Severity | Status | Linked defect | Notes |
|---|---|---|---|---|---|
| _(empty — populate during execution)_ | | | | | |

### Defect severity definitions
- **Critical:** blocks a core business workflow, causes data loss/corruption, or exposes another
  tenant's data.
- **High:** a major feature is broken or behaves incorrectly, with a workaround that is
  difficult or non-obvious.
- **Medium:** a feature works but with a clear, reproducible flaw; a reasonable workaround
  exists.
- **Low:** cosmetic, copy, or minor usability issue with no functional impact.

### Defect reproduction template
```
Title:
Test Case ID:
Severity:
Environment: (E2E / local dev — specify backend+frontend ports and DB name)
Account/Role used:
Preconditions:
Steps to reproduce:
  1.
  2.
Expected result:
Actual result:
Screenshot/evidence file(s):
Browser/viewport:
First observed: (date)
```

### Screenshot/evidence naming convention
`<TEST-ID>_<short-kebab-case-description>_<YYYYMMDD>.png` — e.g.
`ADM-027_verify-payment-dialog_20261225.png`. Store alongside (not inside) the application source
tree, in whatever evidence-tracking location the test team maintains outside this repository.

### Retest and regression procedure
1. Fix is implemented and deployed to the test environment.
2. Original failing test case is re-executed exactly as written; status updated to PASS/FAIL.
3. Every other test case in the same module/feature area is re-run as a regression check before
   the fix is considered complete, not just the one that originally failed.
4. If the fix touches a cross-portal workflow (§H), the entire relevant XPT-xxx sequence is
   re-run end to end, not just the single step that was broken.

### Final sign-off checklist
- [ ] Every Critical-priority case has a recorded PASS, or an open, tracked defect.
- [ ] All 7 cross-portal workflows (§H) have been executed at least once, including their
      negative scenarios.
- [ ] All Security (§I) cases have a recorded result.
- [ ] No test case was marked PASS without actually being executed.
- [ ] The failed/blocked case register is empty, or every remaining entry has an accepted,
      documented reason for not blocking sign-off.
- [ ] This document's "Test execution summary" table reflects the true final counts.

---

## Index of All Test Cases

| Prefix | Range | Count |
|---|---|---:|
| PUB | PUB-001 – PUB-032 | 32 |
| CRE | CRE-001 – CRE-036 | 36 |
| BRD | BRD-001 – BRD-029 | 29 |
| ADM | ADM-001 – ADM-037 | 37 |
| XPT | XPT-001 – XPT-007 | 7 |
| SEC | SEC-001 – SEC-014 | 14 |
| REL | REL-001 – REL-011 | 11 |
| UI | UI-001 – UI-014 | 14 |
| REG | REG-001 – REG-012 | 12 |
| **Total** | | **192** |

Every ID above is unique (no two test cases in this document share an ID) and every case
includes execution steps and at least one expected result. All `Actual Result` fields are blank
and all `Status` fields read `NOT TESTED`, as required — no case was pre-marked based on
automated test results or assumed behavior.
