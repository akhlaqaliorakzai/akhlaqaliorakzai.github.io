# Remaining Authenticated-Portal Loading & Error-Handling Audit

**Status: read-only investigation, produced 2026-12-24.** Every finding below was confirmed by
reading the current source file directly (not by trusting
`docs/PLATFORM_ARCHITECTURE_AND_CROSS_PORTAL_WORKFLOW_GUIDE.md`,
`docs/ADMIN_PORTAL_FINAL_AUDIT_AND_READINESS_REPORT.md`, or `docs/CREATOR_PORTAL_AUDIT.md`
unchecked — those were used only as a starting map of where to look). No application source,
test, schema, database, or configuration file was modified in the course of producing this
document.

---

## 1. Scope and investigation method

Every page component under `src/pages/{admin,brand,creator}/*.tsx` was read or grep-censused for
its own data-fetch and error-handling shape (`.then(`/`.catch(` counts, then direct reads of every
file where the census was ambiguous or the file hadn't already been fixed this session). Every
feature component rendered as a tab/panel inside those pages (`admin-*-panel.tsx`,
`brand-*-panel.tsx`, the three `creator-*-tab.tsx` components) was checked the same way, since the
task explicitly calls these out ("panels, tabs"). For every file already fixed earlier in this
session, the current source was re-read to confirm the fix is still present (no regression), not
assumed from memory.

A component is only called a **confirmed defect** if direct reading shows: no `.catch()` at all
(an unhandled rejection), or a `.catch()` that collapses every failure into a misleading state
(e.g. "not found" for a network error), with no way for the user to recover except an unrelated
action (changing a filter, refreshing the whole page). A toast-only `.catch()` that preserves
already-loaded data and never leaves an unhandled rejection is **not** classified as a defect
merely for lacking a dedicated Retry button — consistent with this task's own instruction, and
with how the prior Admin final audit (§4, P2-3) already treated this exact distinction.

## 2. Excluded — already confirmed fixed, re-verified in this pass

Every one of the following was re-read directly in this pass and confirmed to still have the
established `hasError`/`isRetrying`/`requestIdRef` + `EmptyState`-with-Retry pattern (or, for
list-style panels, the equivalent inline-banner-on-subsequent-failure variant): Admin Overview,
Admin Brands directory, Admin Creators directory, Admin Creator Detail, Admin Audit Log, Admin
Finance Overview, Admin Payments panel, Admin Invoices panel and detail, Admin Deliverables panel,
Admin Bank Instructions panel, Admin Referrals panel, Admin Billing Evidence panel,
`AdminWalletsList`, Brand Campaign Detail. No regression found in any of them.

**Also confirmed already fixed, discovered during this pass** (not previously listed as excluded,
but verified to already carry the identical established pattern — likely from the same "Creator
Portal V1, Phase 3" hardening pass referenced in this session's notification work): Creator
Overview, Creator Earnings, Creator Referrals, Creator Wallet, Creator Analytics. All five were
read in full and confirmed to already use `hasError`/`isRetrying`/`requestIdRef` +
`EmptyState`-with-Retry, identically to the Admin pages fixed this session. **These are excluded
from the remaining-defects list below and should not be re-fixed.**

## 3. Confirmed remaining defects

### Admin Portal

| # | Page/component | File | Request | Failure behavior | Impact | Test file? | Scope |
|---|---|---|---|---|---|---|---|
| A1 | Campaigns list | `src/pages/admin/admin-campaigns-page.tsx` | `adminCampaignsService.list(...)` | `let active = true` cleanup only, **no `.catch()`** — unhandled rejection, permanent skeleton | Admin cannot browse campaigns at all after a transient failure | None | Small |
| A2 | Campaign detail | `src/pages/admin/admin-campaign-detail-page.tsx` | `adminCampaignsService.get(id).then(...)` | **No `.catch()` at all** — permanent `PageLoader`; also no 404-vs-other-failure distinction | Blocks the entire campaign workspace (overview, deliverables, participants, applications, submissions tabs, lifecycle controls, brand-review panel all depend on this one fetch) | None | Small–Medium |
| A3 | Campaign edit (load) | `src/pages/admin/admin-campaign-edit-page.tsx` | `adminCampaignsService.get(id).then(...)` | **No `.catch()`** — permanent `PageLoader`, blocks editing entirely | Admin cannot edit a campaign at all until the page is abandoned and retried from scratch | None | Small |
| A4 | Social-metrics review queue | `src/features/social/components/admin-social-metrics-panel.tsx` | `adminSocialMetricsService.list(...)` | **No `.catch()`** — permanent skeleton (already identified in the prior Admin final audit, P2-2; re-confirmed still unfixed) | Admin cannot review any self-reported social statistics after a transient failure | Yes (`admin-social-metrics-panel.test.tsx`, 10 tests — none cover the failure path) | Small |

**All four: P2** — each is a single page/component with no retry and no unhandled-rejection
protection, but blast radius is one workspace, not the whole Admin Portal, and the established fix
recipe (already applied successfully to 9+ other Admin components this session) is directly
reusable.

### Brand Portal

| # | Page/component | File | Request | Failure behavior | Impact | Test file? | Scope |
|---|---|---|---|---|---|---|---|
| B1 | Overview/dashboard | `src/pages/brand/brand-overview-page.tsx` | `brandCampaignsService.dashboard()` | **No `.catch()`** on the stats call (the sibling `notificationsService.list(...)` call *does* already have one, degrading to an empty activity feed) | Brand's landing page is stuck loading after a transient failure | None | Small |
| B2 | Campaigns list | `src/pages/brand/brand-campaigns-page.tsx` | `brandCampaignsService.list(...)` | `active`-boolean cleanup only, **no `.catch()`** | Brand cannot see any of their campaigns after a transient failure | None | Small |
| B3 | Campaign edit (load) | `src/pages/brand/brand-campaign-edit-page.tsx` | `brandCampaignsService.get(id).then(...)` | **No `.catch()`** — blocks editing entirely | Brand cannot edit a draft/changes-requested campaign at all | None | Small |
| B4 | Profile (+ password change) | `src/pages/brand/brand-profile-page.tsx` | `brandProfileService.getMe()` | **No `.catch()`** — permanent `PageLoader`, and this page also hosts `ChangePasswordForm` | Brand cannot view/edit their company profile **or** change their password until this fetch succeeds | None | Small |
| B5 | Billing/invoice detail | `src/pages/brand/brand-billing-detail-page.tsx` | `brandBillingService.get(id)` | `.catch(() => setInvoice(null))` — **collapses every failure into "Invoice not found"**, the exact bug class just fixed on Brand Campaign Detail and Admin Billing Detail | Misleads the Brand into thinking a transient failure means the invoice doesn't exist, with no retry | None | Small–Medium |

**All five: P2**, for the same reasoning as Admin's — B5 is the highest-value single fix since its
exact pattern (404-vs-error distinction + retry + stale-id guard) was just proven on two sibling
pages this session.

| # | Panel (tab inside Brand Campaign Detail) | File | Request | Failure behavior | Impact | Test file? | Scope |
|---|---|---|---|---|---|---|---|
| B6 | Deliverables tab | `src/features/campaign-management/components/brand/brand-deliverables-panel.tsx` | `brandCampaignsService.listDeliverables(...)` | **No `.catch()`** | Only this one tab gets stuck — the parent page (now fixed) still loads | None | Small |
| B7 | Creators/participants tab | `.../brand/brand-participants-panel.tsx` | `brandCampaignsService.listParticipants(...)` | **No `.catch()`** | Same as B6, scoped to this tab | None | Small |
| B8 | Submissions tab | `.../brand/brand-submissions-panel.tsx` | `brandCampaignsService.listSubmissions(...)` | **No `.catch()`** | Same as B6/B7, scoped to this tab | None | Small |

**B6–B8: P3** — each is a secondary tab inside an already-functional parent page (the campaign
detail page itself loads and is usable); a failure here only strands one tab's content, not the
whole workflow.

### Creator Portal

| # | Page/component | File | Request | Failure behavior | Impact | Test file? | Scope |
|---|---|---|---|---|---|---|---|
| C1 | Profile (+ onboarding gate, + password change) | `src/pages/creator/creator-profile-page.tsx` | `creatorProfileService.getMe()` | **No `.catch()`** — permanent `PageLoader` | Notable because `RouteGuard` redirects an incomplete-onboarding Creator to this exact page from every other `/app/creator/*` route — a transient failure here is the single most consequential instance of this bug pattern in the whole platform, though a full page refresh (not a dedicated Retry) remains an available escape, which is why this is scored P2, not P1, consistent with this project's own established severity calibration for "stuck on load" findings | None | Small |
| C2 | Campaign detail | `src/pages/creator/creator-campaign-detail-page.tsx` | `creatorCampaignsService.get(id)` | `.catch(() => setCampaign(null))` — **collapses every failure into "Campaign not found"**; also no stale-id request guard (`refreshRelationship()`'s four sub-fetches — applications, participations, deliverables, submissions — have no `.catch()` at all either, a secondary, lower-severity gap bundled here) | Same misleading-404 bug just fixed on the Brand/Admin equivalents; the four secondary sub-fetches silently leave their section looking merely "empty" (no deliverables shown) rather than erroring, on top of the main issue | Yes (`creator-campaign-detail-page.test.tsx` — exists, but written before this bug class was understood; will need updated assertions, not just additions) | Medium |
| C3 | Campaigns → Discover tab | `src/features/campaign-management/components/creator/creator-discovery-tab.tsx` | `creatorCampaignsService.list(...)` | `active`-boolean only, **no `.catch()`** | Creator cannot discover any campaigns after a transient failure | Yes (`creator-discovery-tab.test.tsx` — exists, no failure-path coverage) | Small |
| C4 | Campaigns → My Applications tab | `.../creator/creator-applications-tab.tsx` | `creatorCampaignsService.myApplications()` | **No `.catch()`** | Creator cannot see any application status after a transient failure | Yes (`creator-applications-tab.test.tsx` — exists, no failure-path coverage) | Small |
| C5 | Campaigns → My Campaigns tab | `.../creator/creator-my-campaigns-tab.tsx` | `creatorCampaignsService.myParticipations()` | **No `.catch()`** | Creator cannot see their accepted campaigns after a transient failure | Yes (`creator-my-campaigns-tab.test.tsx` — exists, no failure-path coverage) | Small |

**C1, C2: P2. C3–C5: P2** (each blocks one of the Campaigns page's three tabs entirely, with no
recovery short of switching tabs back and forth or reloading — scored the same as Admin/Brand's
equivalent list pages, not lower, since each tab is a genuinely separate, fully-blocking workflow
for that specific view).

## 4. Uncertain cases (not classified as confirmed defects — flagged for awareness only)

The following already have a `.catch()` that shows a toast and preserves existing data, matching
the already-established, already-reviewed "toast-only" convention (`AdminReferralsPanel`,
`AdminBankInstructionsPanel`, both previously assessed in the Admin final audit, §4 P2-3):
`admin-applications-panel.tsx`, `admin-participants-panel.tsx` (campaign-management admin tabs).
Both were re-confirmed in this pass to still follow that same convention. **Per this task's own
instruction, a toast-only error is not automatically a defect** — these remain usable and the
failure is visible (a toast fires) rather than silent. The only residual gap, already noted and
deliberately deprioritized in the prior audit, is that a *first-load* failure on one of these still
leaves a permanent skeleton behind the toast (no dedicated Retry button) — this is restated here as
the same already-known, already-deprioritized pattern, not a new finding, and is **not** added to
the confirmed-defects count in §6.

No other ambiguous cases were found — every other component censused either clearly had the
established fix already, clearly had no error handling at all, or clearly had no component-owned
fetch to begin with (see §5).

## 5. Components requiring no action

- **Admin**: `admin-applications-panel.tsx`, `admin-participants-panel.tsx` (toast-only, see §4);
  `admin-campaign-review-panel.tsx`, `campaign-lifecycle-controls.tsx` (no own fetch — receive data
  via props from the parent detail page; their reliability is entirely a function of A2 above);
  `admin-campaign-new-page.tsx` (no fetch — a pure create form); `admin-account-page.tsx` (no
  fetch — renders only `ChangePasswordForm`); `admin-billing-page.tsx`/`admin-billing-new-page.tsx`
  (thin wrappers around already-fixed children or a pure create form).
- **Brand**: `brand-campaign-new-page.tsx` (no fetch); `brand-review-controls.tsx` (no own fetch,
  action-only); `brand-billing-page.tsx`, `brand-campaign-detail-page.tsx` (already fixed, §2).
- **Creator**: `creator-overview-page.tsx`, `creator-earnings-page.tsx`,
  `creator-referrals-page.tsx`, `creator-wallet-page.tsx`, `creator-analytics-page.tsx` (already
  fixed, §2); `creator-campaigns-page.tsx` itself (no own fetch — delegates entirely to its three
  tabs, C3–C5); `creator-impact-card-page.tsx` (confirmed placeholder, no data fetch of any kind).

## 6. Confirmed-defect count by portal and priority

| Portal | P1 | P2 | P3 | Total |
|---|---|---|---|---|
| Admin | 0 | 4 (A1–A4) | 0 | 4 |
| Brand | 0 | 5 (B1–B5) | 3 (B6–B8) | 8 |
| Creator | 0 | 5 (C1–C5) | 0 | 5 |
| **Total** | **0** | **14** | **3** | **17** |

No P1 was found anywhere — every confirmed defect blocks one page or one tab, not an entire
portal, and every one already has a proven, low-risk fix recipe demonstrated on 9+ components this
session without regression.

## 7. Recommended implementation order

Grouped to keep each change small and independently verifiable, ordered by practical impact and by
reusing the just-proven fix recipe while it's freshest:

1. **C1 — Creator Profile.** Highest practical impact of any single item (the onboarding-redirect
   consequence), smallest fix, same recipe as every Admin page already done.
2. **B4 — Brand Profile.** Same shape as C1, same recipe, also gates password change.
3. **A2 — Admin Campaign Detail**, then **C2 — Creator Campaign Detail.** Both need the fuller
   recipe (404-vs-error distinction + retry + stale-id guard) just proven on Brand Campaign Detail
   — do these two next while that exact pattern is freshest, completing the "campaign detail" trio
   across all three portals. C2 additionally needs its four `refreshRelationship()` sub-fetches
   given a `.catch()` (toast-only is sufficient there, consistent with §4's convention) — a small
   addition to the same change, not a separate task.
4. **A1, B2 — Admin/Brand Campaigns lists**, then **C3, C4, C5 — Creator's three Campaigns tabs.**
   All six share the identical list-page recipe; doing the two portal-level lists first validates
   the recipe once more before touching three tabs in the same file (`creator-campaigns-page`'s
   children), which should be done together since they share the same parent page and the same
   `active`-boolean-to-`requestIdRef` migration.
5. **A3, B3 — Admin/Brand Campaign edit pages.** Same small recipe as the list pages; grouped
   because they're the two remaining "load-then-prefill-a-form" pages.
6. **B1 — Brand Overview.** Same recipe; the sibling notifications fetch already has a working
   `.catch()` to model the new one after within the same file.
7. **B5 — Brand Billing Detail.** Directly reuses the Brand Campaign Detail / Admin Billing Detail
   recipe verbatim (same 404-vs-error-vs-retry shape, same portal's existing sibling pages).
8. **A4 — Admin Social Metrics panel.** Standalone; already has a test file to extend rather than
   create from scratch.
9. **B6, B7, B8 — Brand's three secondary campaign-detail tabs.** Lowest priority (P3); do these
   last and together, since they're three near-identical small panels inside one already-fixed
   parent page.

Do not introduce a shared error-handling hook/HOC to cover all 17 at once — each fix remains a
small, in-file change following the existing, already-proven pattern, exactly as every prior
session task in this project has done one component at a time.

## 8. Overall reliability assessment

The Admin Portal is now the most thoroughly hardened of the three (14 of its ~20 data-loading
surfaces already fixed this session, leaving 4 confirmed gaps, all on the Campaigns/Social
Statistics side rather than Finance). The Creator Portal is unexpectedly far along on its own —
5 of its 9 pages were already hardened with the identical established pattern before this task
began, independent of this session's own work, leaving a focused remainder of exactly the
Campaigns workflow (profile, campaign detail, and the three Campaigns-page tabs). The Brand
Portal has received the least attention so far — only its Billing-overview/invoice-list and
(as of the immediately preceding task) Campaign Detail page have the established pattern; its
Overview, Campaigns list, Campaign edit, Profile, and Billing Detail pages all still have the
original unhandled-rejection or misleading-404 bug.

No new category of defect was found beyond the two already well-understood from this session's
own prior work: unhandled initial-load rejections (permanent skeleton/spinner), and — on detail
pages specifically — collapsing every failure into a misleading "not found" message. Every
confirmed item in this punch list is fixable with the exact recipe already proven correct and
regression-free on 9+ components. The list in §6 is finite and ready for implementation in the
order given in §7.
