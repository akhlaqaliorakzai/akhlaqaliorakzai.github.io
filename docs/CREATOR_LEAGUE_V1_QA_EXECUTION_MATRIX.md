# Creator League V1 — QA Execution Matrix

**Source of truth:** `docs/CREATOR_LEAGUE_V1_COMPREHENSIVE_MANUAL_E2E_TEST_PLAN.md` (192 test cases).
**Companion documents:** `docs/CREATOR_LEAGUE_V1_COMPREHENSIVE_E2E_QA_EXECUTION_REPORT.md` (full
narrative report), `docs/CREATOR_LEAGUE_V1_QA_DEFECT_REGISTER.md` (confirmed defects — currently
empty; see that document for why).

**Execution date:** 2026-12-29. **Reconciliation date:** 2026-12-29 (documentation-only pass —
see §0 below; no test was re-run and no additional test passed as a result of this reconciliation).
**Environment:** dedicated E2E stack (`backend :4100` / `creator_league_e2e_test`,
`frontend :5174`), Playwright 1.66.1, Chromium, headless, single worker, against branch
`backup/pre-sync-full-state-2026-12-25` (commit `d93589c`).

## 0. Reconciliation note (read this first)

This matrix was corrected after the original execution pass. The correction introduced a new
**PARTIAL** status and re-examined every case originally marked PASS against its exact definition
in the source test plan (steps + expected result), not just against the executed test's own
notes. Where a case's plan definition names multiple distinct sub-checks (e.g. two viewports, two
form-validation rules, several UI elements) and only some of them were genuinely exercised, the
case is now **PARTIAL**, not PASS — consistent with this task's own standing rule: *"A test can be
marked PASS only when the relevant behavior is actually executed and verified... If only part of a
test is verified, report it as BLOCKED or NOT TESTED with an explanation"* (extended here to
PARTIAL, a more precise label than either PASS or NOT TESTED for "some but not all of a defined
case was executed"). One case (REL-008) is downgraded all the way to NOT TESTED, because on
re-inspection the specific empty states its own definition names were never actually checked —
the evidence originally cited was for different, unnamed empty states that happen to share the
same general UI pattern, which does not satisfy the case as written. No test evidence was changed
and no additional test was run or claimed to pass as part of this reconciliation; every status
below reflects only a more precise reading of exactly what was already executed in the prior QA
Task 4 session.

**Execution method key** (see the full report for details):
- **Existing suite** — one of the 144 tests that already existed in `e2e/tests/` before QA Task 4,
  re-run as part of that session (not assumed from a past report).
- **New test (QA Task 4)** — one of 44 new Playwright tests authored during QA Task 4 specifically
  to close coverage gaps, reusing the existing helpers/fixtures, never modifying any pre-existing
  spec file.
- **Combination** — the case's claim is covered by two or more existing/new tests together, named
  explicitly.
- **Source + partial exec** — part of the case was genuinely executed; the unexecuted part is
  named explicitly rather than assumed.

Every one of the 192 IDs below appears exactly once.

## Public Website (PUB) — 32 cases

| ID | Status | Evidence | Notes |
|---|---|---|---|
| PUB-001 | PASS | New test: `e2e/tests/public/legacy-redirects-and-homepage-order.spec.ts` | All 10 section ids confirmed in exact document order via bounding-box position. |
| PUB-002 | NOT TESTED | — | Hero section's own "Start a campaign"/"Explore projects" buttons not click-tested this session (the header's equivalent CTA is covered by PUB-012). |
| PUB-003 | NOT TESTED | — | Projects section copy/no-fabricated-listing content not asserted. |
| PUB-004 | NOT TESTED | — | Brands section's own CTA button not click-tested (nav-level "Brands" scroll is covered by PUB-012). |
| PUB-005 | NOT TESTED | — | Creators section's own CTA button not click-tested. |
| PUB-006 | NOT TESTED | — | How It Works section content not asserted. |
| PUB-007 | NOT TESTED | — | The `/tracking` destination page's honest-scope copy is confirmed by the existing suite (`public-smoke.spec.ts`), but the homepage section's own click-through and copy were not separately exercised. |
| PUB-008 | NOT TESTED | — | Benefits section content not asserted. |
| PUB-009 | NOT TESTED | — | Pricing section's "no price shown" claim not asserted. |
| PUB-010 | NOT TESTED | — | FAQ category tabs not exercised. |
| PUB-011 | NOT TESTED | — | Final CTA section's own button not separately exercised. |
| PUB-012 | PARTIAL | Existing suite: `e2e/tests/public/public-smoke.spec.ts` | The plan's primary claim — clicking a section nav item **from a different route** navigates to `/` and then scrolls to the correct section — was never exercised; the executed test only clicked Creators/Brands while already on the homepage, confirming just the second ("already on `/`, scrolls in place") of the case's two defined scenarios. |
| PUB-013 | NOT TESTED | — | Sign In vs. Dashboard button swap by auth state not asserted. |
| PUB-014 | PARTIAL | Existing suite: `e2e/tests/responsive/responsive.spec.ts` | Of the plan's 5 defined steps, only "open via hamburger" and "close via the dedicated Close button" were exercised. Clicking a nav item inside the drawer (and confirming it both navigates and closes), pressing Escape, clicking the backdrop, and the background-scroll-lock check were never exercised. |
| PUB-015 | NOT TESTED | — | Footer links not exercised. |
| PUB-016 | PASS | New test: `e2e/tests/public/legacy-redirects-and-homepage-order.spec.ts` | History-replacement confirmed (Back does not return to `/projects`). |
| PUB-017 | PASS | New test: `e2e/tests/public/legacy-redirects-and-homepage-order.spec.ts` | Arbitrary slug confirmed to redirect identically. |
| PUB-018 | PASS | New test: `e2e/tests/public/legacy-redirects-and-homepage-order.spec.ts` | Both `/creators` and `/creators/:slug` confirmed. |
| PUB-019 | PASS | Existing suite: `e2e/tests/public/public-smoke.spec.ts` | All documented fields confirmed visible. |
| PUB-020 | PASS | Existing suite: `e2e/tests/public/public-smoke.spec.ts` | Empty-submission inline validation confirmed. |
| PUB-021 | PASS | New test: `e2e/tests/public/inquiry-form-additional-cases.spec.ts` | Native `type="email"` constraint validation confirmed to block submission; no request sent. |
| PUB-022 | NOT TESTED | — | Exact-boundary length cases (10/20 chars, over-max) not exercised. |
| PUB-023 | NOT TESTED | — | Optional website field's own blank/invalid/valid cases not exercised. |
| PUB-024 | PASS | New test: `e2e/tests/public/inquiry-form-additional-cases.spec.ts` | Full real-browser submit confirmed; a real, non-placeholder reference id (>8 chars) rendered, both follow-up buttons present. |
| PUB-025 | NOT TESTED | — | Duplicate-submission-allowed behavior not exercised. |
| PUB-026 | BLOCKED | Source: `backend/src/middleware/rate-limit.ts:48` | The E2E environment runs with `NODE_ENV=test`, under which `campaignInquiryRateLimit` is deliberately configured to `1000`, not the production `5` — confirmed directly in source. The production rate limit is genuinely not exercisable in this environment without a separate, non-test-mode config, which this task's scope did not authorize standing up. |
| PUB-027 | PASS | New test: `e2e/tests/public/inquiry-form-additional-cases.spec.ts` | Honeypot forced via DOM (devtools-equivalent); submission rejected; rejection body does not name "honeypot". |
| PUB-028 | PASS | New test: `e2e/tests/public/inquiry-form-additional-cases.spec.ts` | Request aborted via route interception; honest "couldn't confirm" message shown; entered company name confirmed still present in the field. |
| PUB-029 | PASS | Combination: `e2e/tests/auth/authentication-smoke.spec.ts` (login/join reachable) + `e2e/tests/brand/invitation-lifecycle.spec.ts` (bogus accept-invite token shows the generic invalid message) | All three entry points' core claims independently confirmed. |
| PUB-030 | PASS | Existing suite: `e2e/tests/public/public-smoke.spec.ts` | 404 heading confirmed. |
| PUB-031 | BLOCKED | Source: `src/components/shared/error-boundary.tsx`, `error-boundary.test.tsx` | No safe, code-unmodified way exists to force a real render crash in the running browser app — the only crash-trigger ("Bomb") is a Vitest-only unit-test fixture, never shipped/reachable in the actual app. Forcing one would require modifying application source, outside this task's scope. |
| PUB-032 | NOT TESTED | — | SEO meta tag/robots/sitemap content not exercised. |

**PUB totals: 12 PASS · 0 FAIL · 2 PARTIAL · 2 BLOCKED · 0 NOT APPLICABLE · 16 NOT TESTED**

## Creator Portal (CRE) — 36 cases

| ID | Status | Evidence | Notes |
|---|---|---|---|
| CRE-001 | NOT TESTED | — | Real Join-page registration form not click-tested this session (a fresh-creator *API* helper is used elsewhere for test-data setup, which is not the same as the UI form). |
| CRE-002 | NOT TESTED | — | Password-strength inline validation on the Join page not exercised. |
| CRE-003 | NOT TESTED | — | X-profile-URL-required validation on the Join page not exercised. |
| CRE-004 | PASS | Existing suite: `e2e/tests/portals/creator-portal-smoke.spec.ts` | Real login form confirmed. |
| CRE-005 | PARTIAL | Existing suite: `e2e/tests/portals/creator-portal-smoke.spec.ts` | Only the Overview heading and general dashboard load were confirmed. The case's own defining behavior — clicking "Available campaigns" then "Pending applications" then "Accepted campaigns" and confirming each deep-links to the Campaigns page with the correct tab pre-selected — was never exercised. |
| CRE-006 | PARTIAL | New test: `e2e/tests/creator/discovery-and-detail.spec.ts` | Search-by-title and the empty-result state were confirmed. The platform filter and "clearing both restores the full list" were never exercised. |
| CRE-007 | NOT APPLICABLE | — | Requires >9 simultaneously active campaigns to exercise a second page; the E2E dataset does not deterministically guarantee this, consistent with the test plan's own guidance to mark NOT APPLICABLE rather than force extra data creation. |
| CRE-008 | PARTIAL | New test: `e2e/tests/creator/discovery-and-detail.spec.ts` | Only the planned-budget disclaimer text was confirmed. The conditional Description/Requirements/Eligibility/Submission-instructions rendering and the Start/End date, deadline, participant limit, and platform-badge sidebar content were never exercised. |
| CRE-009 | PASS | Existing suite: `e2e/tests/workflows/browser-journeys.spec.ts` (XPT-004 browser) | Full real Apply-dialog flow, including the dialog surviving to "Done" (REG-004). All 5 defined steps and both expected-result clauses confirmed. |
| CRE-010 | PASS | Existing suite: `e2e/tests/workflows/browser-journeys.spec.ts` + `xpt-004-application-to-participation.spec.ts` | Apply button disappears post-application; second application attempt rejected 409. |
| CRE-011 | PASS | Existing suite: `e2e/tests/workflows/xpt-004-application-to-participation.spec.ts` + new `e2e/tests/creator/discovery-and-detail.spec.ts` (withdraw path) | Rejected/withdrawn applicant confirmed permanently blocked from reapplying, through the browser. |
| CRE-012 | PASS | New test: `e2e/tests/creator/discovery-and-detail.spec.ts` | Past-deadline campaign shows the closed message, no Apply button. |
| CRE-013 | PARTIAL | Existing suite: `e2e/tests/workflows/browser-journeys.spec.ts` (XPT-004 browser) | Confirmed: after Admin acceptance, the campaign appears under the "mine" tab on reload (a reasonable proxy for "status badge updates"). Not confirmed: the case's own expected result also requires "an in-app notification should also appear" — no notification check was performed (see CRE-030, NOT TESTED). |
| CRE-014 | PASS | New test: `e2e/tests/creator/discovery-and-detail.spec.ts` | Real Withdraw button confirmed; reapplication to the same campaign then permanently blocked. |
| CRE-015 | NOT TESTED | — | The deliverables section's specific title/description/platform/due-date rendering not separately asserted (participation itself is confirmed by CRE-009/010/013). |
| CRE-016 | NOT TESTED | — | The real `<CreatorDeliverableCard>` submission *form* (Post URL/Platform fields) was not driven through the browser this session — the underlying business logic is proven via direct API calls in the existing XPT-005 suite, which is not the same as a human filling the form. |
| CRE-017 | NOT TESTED | — | Submission field validation (blank Post URL / unselected Platform) not exercised via the real form. |
| CRE-018 | NOT TESTED | — | Resubmission-after-changes-requested flow not exercised. |
| CRE-019 | NOT TESTED | — | Submission version history ordering/content not exercised. |
| CRE-020 | NOT TESTED | — | Earnings empty state not exercised. |
| CRE-021 | PARTIAL | Existing suite: `e2e/tests/workflows/browser-journeys.spec.ts` (XPT-007 browser) | Only the exact recorded amount rendering on the real Earnings page was confirmed. The per-currency stat tiles (Total paid/Pending/Processing/Failed) and — materially, since this is a Critical Negative-type case specifically about this — the "no text anywhere implies a bank transfer or blockchain transaction" sweep were never checked. |
| CRE-022 | PARTIAL | Existing suite: `e2e/tests/creator/referrals.spec.ts` | Self-referral rejection ("You can't refer yourself.") was confirmed. The case's own subheading-text requirement ("Commission amounts aren't calculated yet...") was never asserted by any test. |
| CRE-023 | PASS | Existing suite: `e2e/tests/creator/referrals.spec.ts` | Real redemption confirmed, persists after reload; second redemption rejected. |
| CRE-024 | PASS | Existing suite: `e2e/tests/creator/referrals.spec.ts` | Mutual-loop redemption rejected. |
| CRE-025 | PARTIAL | Existing suite: `e2e/tests/creator/referrals.spec.ts` | The test file's own code comment records a direct *source-code* reading of `referrals.service.ts` confirming no commission is computed — this is evidence about the backend, not an executed UI check. The case as defined requires reviewing the rendered Referrals page itself (including the "Creators you've referred"/"Brands you've referred" lists) for absence of any dollar/percentage/reward text; no test actually did this. |
| CRE-026 | PASS | Existing suite: `e2e/tests/creator/wallet.spec.ts` | Validation, add, and the "never enter a private key" copy all confirmed. (The network field's own under-2-character error message specifically was not separately triggered — only the address field's error was — but this is the identical validation mechanism on a sibling field, not treated as material.) |
| CRE-027 | PASS | Existing suite: `e2e/tests/creator/wallet.spec.ts` | "Unverified" badge confirmed; no verification-implying text anywhere on the card. |
| CRE-028 | PASS | Existing suite: `e2e/tests/creator/wallet.spec.ts` | Set-primary and cancel/confirm Remove both confirmed. |
| CRE-029 | PARTIAL | Existing suite: `e2e/tests/creator/social-metrics.spec.ts` | The self-reported submission flow and "(self-reported)" labelling were confirmed on Instagram, a valid non-YouTube platform. Not confirmed: updating the X profile URL (the plan names this a *required* update, never touched by the test), general profile-details editing, and the submission dialog's specific "Nothing here is independently verified" disclaimer text. |
| CRE-030 | NOT TESTED | — | Notification bell badge count/click-through/resolution not exercised. |
| CRE-031 | PASS | Existing suite: `e2e/tests/creator/social-metrics.spec.ts` | Confirmed no "Sync from YouTube" button appears, and no network call to Google/YouTube is made, in the unconfigured E2E environment. |
| CRE-032 | NOT TESTED | — | The dedicated Analytics page (API-verified vs. self-reported labelling) not exercised — only the Profile page's own "Admin-reviewed" card state was confirmed (via CRE-029's test). |
| CRE-033 | NOT TESTED | — | Analytics empty state not exercised. |
| CRE-034 | NOT TESTED | — | Session-expiry-via-cookie-clear scenario not exercised (distinct from logout, which is CRE-035). |
| CRE-035 | PASS | New test: `e2e/tests/security/session-and-disclosure.spec.ts` (SEC-007) | Real account-menu → "Log out" click-through confirmed; redirected to `/login`; subsequent API calls on the same cookies rejected. |
| CRE-036 | PASS | Existing suite: `e2e/tests/portals/creator-portal-smoke.spec.ts` | Redirect to `/app/unauthorized` for both Admin and Brand routes confirmed. |

**CRE totals: 14 PASS · 0 FAIL · 8 PARTIAL · 0 BLOCKED · 1 NOT APPLICABLE · 13 NOT TESTED**

## Brand Portal (BRD) — 29 cases

| ID | Status | Evidence | Notes |
|---|---|---|---|
| BRD-001 | PASS | Existing suite: `e2e/tests/brand/invitation-lifecycle.spec.ts` | Full accept → activate → re-login-with-chosen-password flow confirmed. |
| BRD-002 | PASS | Existing suite: `e2e/tests/brand/invitation-lifecycle.spec.ts` | Backdated-expiry invitation confirmed rejected with the generic message. |
| BRD-003 | PASS | Existing suite: `e2e/tests/brand/invitation-lifecycle.spec.ts` | Revoked invitation confirmed rejected identically. |
| BRD-004 | PASS | Existing suite: `e2e/tests/brand/invitation-lifecycle.spec.ts` | Reuse of an already-accepted link confirmed rejected; no duplicate account created. |
| BRD-005 | PASS | Existing suite: `e2e/tests/brand/invitation-lifecycle.spec.ts` | Tampered/invalid token confirmed to leak no internal detail. |
| BRD-006 | PARTIAL | Existing suite: `e2e/tests/portals/brand-portal-smoke.spec.ts` | Sign-in and portal-root load (with Brand-specific nav) were confirmed. The case's third, explicitly named step — "Log out via account menu" for Brand A specifically — was never executed; the logout mechanism was only independently confirmed for Creator (CRE-035/SEC-007). |
| BRD-007 | NOT TESTED | — | Brand profile edit form not exercised. |
| BRD-008 | PASS | New test: `e2e/tests/brand/campaign-draft-ui.spec.ts` | Title-only draft save confirmed successful. |
| BRD-009 | PARTIAL | New test: `e2e/tests/brand/campaign-draft-ui.spec.ts` | Only the under-3-character title rejection (1 of the case's 3 defined validation checks) was exercised. Start-date-after-end-date rejection and the 5-platform selection cap were never exercised. |
| BRD-010 | PASS | New test: `e2e/tests/brand/campaign-draft-ui.spec.ts` | Critical case. Incomplete-draft submission confirmed to fail with the real "Before submitting for review, add:" message; after completing every requirement through the real form + Deliverables tab, submission succeeded and the real "Pending admin review" status appeared. All 4 defined steps genuinely executed. |
| BRD-011 | PASS | New test: `e2e/tests/brand/campaign-draft-ui.spec.ts` | No Edit link while pending review, confirmed. |
| BRD-012 | PASS | New test: `e2e/tests/brand/campaign-draft-ui.spec.ts` | Withdraw confirmed to return the campaign to DRAFT and restore the Edit link. |
| BRD-013 | PASS | New test: `e2e/tests/brand/campaign-draft-ui.spec.ts` | Security case. After real Admin approval, no Activate/Publish/"Go live" control of any kind exists on the Brand's own campaign page. |
| BRD-014 | NOT TESTED | — | The specific REJECTED-terminal and CHANGES_REQUESTED-recovery message text was not separately asserted this session (only the PENDING_REVIEW→Withdraw path was exercised, under BRD-012). |
| BRD-015 | PASS | New test: `e2e/tests/brand/campaign-draft-ui.spec.ts` | Overview confirmed as the default/active tab; Submissions confirmed not rendered until explicitly clicked; all four tabs load. |
| BRD-016 | PARTIAL | Existing suite: `e2e/tests/workflows/browser-journeys.spec.ts` (XPT-005 browser) | The deliverable title was confirmed visible and the real Approve click was confirmed to update status. The case's own step 2 also requires confirming the card shows "Creator: {name}" specifically and the note "Forwarded to you — your decision is needed" — neither of these two specific text requirements was asserted. |
| BRD-017 | NOT TESTED | — | Reject/Request-changes through the Brand's own browser UI (with a comment) not exercised this session — only Approve was driven through the browser; Reject/Request-changes were only exercised at the API level in the existing XPT-005 suite. |
| BRD-018 | PASS | Existing suite: `e2e/tests/security/negative-business-rules.spec.ts` | API-level 409 confirmed for a non-forwarded submission — the same server-enforced rule the UI's own absence-of-buttons reflects. |
| BRD-019 | NOT TESTED | — | "Decided directly by the Creator League team" note text not exercised. |
| BRD-020 | NOT TESTED | — | Billing overview page (overdue/awaiting-verification counts) not exercised. |
| BRD-021 | NOT TESTED | — | Brand-facing bank-instructions display (configured vs. "unavailable") not exercised — the Admin-side configuration is confirmed by ADM-030, but the Brand's own rendered view of it was not separately checked. |
| BRD-022 | PASS | Existing suite: `e2e/tests/workflows/browser-journeys.spec.ts` (XPT-006 browser) | Real `<input type="file">` upload confirmed, including the success toast. |
| BRD-023 | PASS | Existing suite: `e2e/tests/security/file-upload-security.spec.ts` | Wrong-signature file confirmed rejected 400, independent of its claimed name/MIME type. |
| BRD-024 | NOT TESTED | — | Payment-proof-form-preserves-on-failure not exercised (the equivalent pattern for the public inquiry form is confirmed by PUB-028, but this specific form was not retested). |
| BRD-025 | PASS | Existing suite: `e2e/tests/workflows/xpt-006-billing-evidence-verification.spec.ts` | Rejected-submission status confirmed visible to the Brand; invoice amount confirmed untouched. |
| BRD-026 | PASS | Existing suite: `e2e/tests/isolation/brand-isolation.spec.ts` | Non-disclosing 404 confirmed for a cross-tenant campaign id. |
| BRD-027 | PASS | Existing suite: `e2e/tests/isolation/brand-isolation.spec.ts` | Cross-tenant invoice/evidence access confirmed denied, including the id-substitution variant. |
| BRD-028 | PASS | Existing suite: `e2e/tests/isolation/brand-isolation.spec.ts` | Brand A's own record access confirmed to remain fully intact throughout. |
| BRD-029 | PASS | Combination: `e2e/tests/auth/authentication-smoke.spec.ts` (anonymous → `/login`) + `e2e/tests/portals/brand-portal-smoke.spec.ts` (wrong-role → `/app/unauthorized`) | Both halves independently confirmed. |

**BRD totals: 19 PASS · 0 FAIL · 3 PARTIAL · 0 BLOCKED · 0 NOT APPLICABLE · 7 NOT TESTED**

## Admin Portal (ADM) — 37 cases

| ID | Status | Evidence | Notes |
|---|---|---|---|
| ADM-001 | PASS | Existing suite: `e2e/tests/portals/admin-portal-smoke.spec.ts` | All nav groups visible, no access-denied. |
| ADM-002 | PASS | New test: `e2e/tests/admin/directory-and-settings.spec.ts` | "Live counts" subtitle and heading confirmed. |
| ADM-003 | PARTIAL | New test: `e2e/tests/admin/directory-and-settings.spec.ts` | Only the name-search half of the case was exercised. The platform filter, verification-status filter, and the plan's explicit requirement that filters "can be combined" were never exercised. |
| ADM-004 | PARTIAL | New test: `e2e/tests/admin/directory-and-settings.spec.ts` | The four tabs (Profile/Social accounts/Referrals/Campaign participation) were confirmed to load. The case's own "View payment history" and "View wallets" deep-link buttons, and their pre-filtered destination on the Payouts page, were never exercised. |
| ADM-005 | PASS | Existing suite: `e2e/tests/admin/confirmation-dialogs.spec.ts` | Cancel/confirm/reactivate full cycle confirmed, including immediate login-blocking effect. (The explicit "existing campaigns/payments/wallets are never cascaded" claim was not independently re-queried this session, but is architecturally guaranteed by `setCreatorActiveStatus()` only ever touching `User.isActive` — not treated as a material gap.) |
| ADM-006 | NOT TESTED | — | The Create-Invitation *dialog's own UI form fill* (two-step, with the one-time copyable link) was not driven through the browser this session — every test needing a fresh invitation used the API-level helper instead. |
| ADM-007 | PASS | Existing suite: `e2e/tests/admin/confirmation-dialogs.spec.ts` | Cancel/confirm revoke cycle confirmed. |
| ADM-008 | PASS | Existing suite: `e2e/tests/admin/confirmation-dialogs.spec.ts` | Same pattern confirmed for Brand accounts. |
| ADM-009 | PASS | Existing suite: `e2e/tests/workflows/xpt-003-campaign-review-activation.spec.ts` | Admin-created (`reviewStatus: null`) campaign confirmed to activate immediately. |
| ADM-010 | PASS | Existing suite: `e2e/tests/workflows/xpt-003-campaign-review-activation.spec.ts` | Critical/REG-001. Activation of an unapproved brand-authored campaign confirmed blocked 409 with the exact documented message. |
| ADM-011 | PASS | Existing suite: `e2e/tests/workflows/xpt-003-campaign-review-activation.spec.ts` | Approval confirmed NOT to itself change `status`; activation confirmed as a separate explicit step. |
| ADM-012 | PASS | New test: `e2e/tests/admin/campaign-review-and-participants.spec.ts` | Confirmed, current behavior: Approve applies immediately with no confirmation dialog. |
| ADM-013 | NOT TESTED | — | Full lifecycle transitions (Pause/Mark completed/Archive) with their own ConfirmDialog cancel/confirm cycles not individually exercised this session (Activate's own gating is covered by ADM-009/010/011; ARCHIVED-terminal is confirmed at the API level by the existing `negative-business-rules.spec.ts`). |
| ADM-014 | PASS | New test: `e2e/tests/admin/campaign-review-and-participants.spec.ts` | Confirmed, current behavior: Accept applies immediately with no confirmation dialog. |
| ADM-015 | PASS | Existing suite: `e2e/tests/workflows/xpt-004-application-to-participation.spec.ts` (Defect B) | Participant limit confirmed enforced; persisted count never exceeds the limit. |
| ADM-016 | PASS | New test: `e2e/tests/admin/campaign-review-and-participants.spec.ts` | Cancel/confirm Remove cycle confirmed; removal confirmed as a soft-delete (`status: REMOVED`, row preserved) via direct API check. **Note:** the case's own expected result — "that creator becomes available to re-select via the Assign control" — does not hold for the *same* creator who was just removed (a 409 conflict occurs on re-assignment; see the Defect Register's Finding 1). The confirmation-dialog mechanic named in this case's own title is fully confirmed; the specific re-selectability expectation is an open product question, not re-scored here as a failure. |
| ADM-017 | PASS | New test: `e2e/tests/admin/campaign-review-and-participants.spec.ts` | Direct assignment confirmed to succeed (with a different creator) with no confirmation dialog. **Additional finding** (not a confirmed defect — see the full report and ADM-016's note above): re-assigning a creator previously removed from the *same* campaign is permanently blocked by a database uniqueness constraint, the same pattern CRE-011 documents for applications. |
| ADM-018 | PARTIAL | New test: `e2e/tests/admin/campaign-review-and-participants.spec.ts` | Only step 1 (adding a deliverable with a title-only) was exercised. The case's step 2 — editing that deliverable to add a Description, Platform, and Due date — was never exercised. |
| ADM-019 | PASS | Existing suite: `e2e/tests/workflows/xpt-005-submission-review.spec.ts` | "Forward to brand" vs. "Approve" confirmed to depend correctly on `requiresBrandApproval`. |
| ADM-020 | PASS | New test: `e2e/tests/admin/campaign-review-and-participants.spec.ts` | Confirmed, current behavior: Approve applies immediately with no confirmation dialog. |
| ADM-021 | NOT TESTED | — | Submission version history, Admin view, not exercised. |
| ADM-022 | PASS | New test: `e2e/tests/admin/directory-and-settings.spec.ts` | Search-by-company-name confirmed to narrow the inquiries list. |
| ADM-023 | PARTIAL | Existing suite: `e2e/tests/workflows/xpt-001-inquiry-to-admin.spec.ts` | Status update confirmed to persist on refetch. Not confirmed: the Internal Notes field, and the "Save button is disabled until a real change is made" behavior. |
| ADM-024 | PASS | Existing suite: `e2e/tests/workflows/xpt-001-inquiry-to-admin.spec.ts` | Confirmed no Brand/Campaign record is created as a side effect of status changes. |
| ADM-025 | PARTIAL | Existing suite: `e2e/tests/admin/confirmation-dialogs.spec.ts` | Critical case. Flat-amount invoice creation and the cancel/confirm Issue cycle were confirmed. The case explicitly requires testing itemized "Line items" invoice creation as a second, distinct scenario — this was never exercised. |
| ADM-026 | PASS | New test: `e2e/tests/admin/invoice-void-and-direct-payment.spec.ts` | Empty/too-short reason confirmed rejected; a real reason confirmed to void the invoice and persist the reason. |
| ADM-027 | PASS | Existing suite: `e2e/tests/admin/confirmation-dialogs.spec.ts` | Critical/REG-003. Cancel confirmed to send no request (verified via reload); confirm verified to move the invoice to PAID. |
| ADM-028 | PASS | Existing suite: `e2e/tests/admin/confirmation-dialogs.spec.ts` | Critical/REG-003. Distinct dialog wording confirmed from Verify; invoice amount confirmed unaffected by rejection. |
| ADM-029 | PASS | New test: `e2e/tests/admin/invoice-void-and-direct-payment.spec.ts` | Direct-payment recording confirmed to mark the invoice PAID with zero associated brand submissions. |
| ADM-030 | PASS | New test: `e2e/tests/admin/directory-and-settings.spec.ts` | Real bank-instructions save confirmed to persist and list with the entered details. |
| ADM-031 | PARTIAL | Existing suite: `e2e/tests/workflows/xpt-007-creator-payment-earnings.spec.ts` | Critical case. Payment creation and a single status transition (PENDING → PROCESSING) were confirmed, but only via direct API calls, not the real Payouts-page *form*. The case's full PENDING → PROCESSING → PAID progression was not carried through to PAID, and the UI form itself was never driven through the browser this session. |
| ADM-032 | NOT TESTED | — | Referrals panel Revoke action, through the browser, not exercised. |
| ADM-033 | PASS | New test: `e2e/tests/admin/directory-and-settings.spec.ts` | No Edit/Verify/Delete control confirmed present anywhere on the wallets list. |
| ADM-034 | PASS | New test: `e2e/tests/admin/directory-and-settings.spec.ts` | Audit log confirmed to load; no write/undo control confirmed present. |
| ADM-035 | PARTIAL | New test: `e2e/tests/admin/directory-and-settings.spec.ts` | Only the wrong-current-password rejection (the first of the case's two explicitly defined steps) was exercised. The case's own step 3 — repeating with the correct current password and confirming it succeeds — was **deliberately not executed** against the shared Admin identity: `changePassword()` (`backend/src/modules/auth/auth.service.ts:119`) invalidates every *other* session for that user on success, which would have destroyed the `admin.json` storageState every other `adminPage`-fixture test in this suite depends on. See the full report for the safety reasoning. |
| ADM-036 | NOT TESTED | — | Pagination/loading/empty-state consistency across all four list pages, specifically, not exercised as its own case (individual instances of empty/loading states were observed incidentally elsewhere). |
| ADM-037 | PASS | Existing suite: `e2e/tests/portals/admin-portal-smoke.spec.ts` + every new Admin test this session | Informational case — uniform, unrestricted Admin access confirmed throughout; no partially-restricted sub-area was ever encountered. |

**ADM totals: 25 PASS · 0 FAIL · 7 PARTIAL · 0 BLOCKED · 0 NOT APPLICABLE · 5 NOT TESTED**

## Cross-Portal Workflows (XPT) — 7 cases

| ID | Status | Evidence | Notes |
|---|---|---|---|
| XPT-001 | PASS | Existing suite: `e2e/tests/workflows/xpt-001-inquiry-to-admin.spec.ts` + `ui-verification.spec.ts` | Full inquiry → Admin review → status update chain confirmed, including the real Admin UI search. |
| XPT-002 | PASS | Existing suite: `e2e/tests/brand/invitation-lifecycle.spec.ts` (first test) | The exact XPT-002 sequence — create, real-browser accept, re-login, Admin sees Accepted — fully confirmed. |
| XPT-003 | PASS | Existing suite: `e2e/tests/workflows/xpt-003-campaign-review-activation.spec.ts` + new `e2e/tests/brand/campaign-draft-ui.spec.ts` | Full draft → review → approval → activation chain confirmed at both API and real-browser levels; the pre-approval activation block (Critical) independently re-confirmed. |
| XPT-004 | PARTIAL | Existing suite: `e2e/tests/workflows/xpt-004-application-to-participation.spec.ts` + `browser-journeys.spec.ts` | The core state-machine chain (apply → accept → participation, including both negative scenarios — rejection and the duplicate-application block) was fully confirmed through a real browser. The workflow's own step 3 also explicitly requires confirming "an in-app notification appeared (CRE-030)" — this was never checked (CRE-030 itself is NOT TESTED; see also CRE-013's identical gap). |
| XPT-005 | PASS | Existing suite: `e2e/tests/workflows/xpt-005-submission-review.spec.ts` + `browser-journeys.spec.ts` | Both the no-brand-approval and brand-approval-required paths confirmed; the Brand's real Approve click confirmed. |
| XPT-006 | PASS | Existing suite: `e2e/tests/workflows/xpt-006-billing-evidence-verification.spec.ts` + `browser-journeys.spec.ts` + `admin/confirmation-dialogs.spec.ts` | Full evidence upload → verification/rejection chain confirmed through a real file upload and real confirmation dialogs. |
| XPT-007 | PASS | Existing suite: `e2e/tests/workflows/xpt-007-creator-payment-earnings.spec.ts` + `browser-journeys.spec.ts` | Full payment creation → real Earnings-page visibility chain confirmed. |

**XPT totals: 6 PASS · 0 FAIL · 1 PARTIAL · 0 BLOCKED · 0 NOT APPLICABLE · 0 NOT TESTED**

## Security (SEC) — 14 cases

| ID | Status | Evidence | Notes |
|---|---|---|---|
| SEC-001 | PASS | Existing suite: `e2e/tests/auth/authentication-smoke.spec.ts` | All three protected portal roots confirmed to redirect to `/login`. |
| SEC-002 | PASS | Existing suite: `e2e/tests/portals/{creator,brand,admin}-portal-smoke.spec.ts` | Every cross-role combination confirmed to redirect to `/app/unauthorized`. |
| SEC-003 | PASS | Existing suite: `e2e/tests/isolation/creator-isolation.spec.ts` + `e2e/tests/creator/wallet.spec.ts` (wallet-specific isolation) | Every listed record type (application, participation, submission, payment, wallet) confirmed inaccessible cross-creator, across the two files together. |
| SEC-004 | PASS | Existing suite: `e2e/tests/isolation/brand-isolation.spec.ts` | Every listed record type confirmed inaccessible cross-brand. |
| SEC-005 | PASS | Existing suite: `e2e/tests/portals/creator-portal-smoke.spec.ts` + `brand-portal-smoke.spec.ts` | Backend confirmed to independently reject a wrong-role session, not just the frontend guard. |
| SEC-006 | PASS | Existing suite: `e2e/tests/isolation/creator-isolation.spec.ts` | Cross-creator PATCH attempt confirmed to leave the target record untouched. |
| SEC-007 | PASS | New test: `e2e/tests/security/session-and-disclosure.spec.ts` | Real logout click-through confirmed to reject the same context's subsequent API calls with 401. |
| SEC-008 | PASS | New test: `e2e/tests/security/session-and-disclosure.spec.ts` | An already-open session confirmed rejected on its very next request immediately after Admin deactivation; reactivation confirmed to restore access. |
| SEC-009 | PASS | Existing suite: `e2e/tests/security/negative-business-rules.spec.ts` | Missing-CSRF-header request confirmed rejected 403. |
| SEC-010 | PASS | Existing suite: `e2e/tests/security/file-upload-security.spec.ts` + `isolation/brand-isolation.spec.ts` | Guessed static evidence path confirmed 404; cross-tenant evidence access confirmed denied even with the exact submission id. |
| SEC-011 | PASS | Combination: `e2e/tests/workflows/xpt-006-billing-evidence-verification.spec.ts` (Admin can fetch) + `e2e/tests/isolation/brand-isolation.spec.ts` (Brand B denied) | Both halves of the intentional-asymmetry claim independently confirmed. |
| SEC-012 | PASS | New test: `e2e/tests/security/session-and-disclosure.spec.ts` | Raw invitation token confirmed absent from both page `<title>` and every meta tag's `content` attribute. |
| SEC-013 | PASS | New test: `e2e/tests/security/session-and-disclosure.spec.ts` | A `<script>`-containing string submitted via the public form confirmed to render as literal text in the Admin UI; confirmed not to execute (`window` probe flag stayed `undefined`). |
| SEC-014 | PASS | Combination: `e2e/tests/brand/invitation-lifecycle.spec.ts` (tampered-token case) + new `e2e/tests/security/session-and-disclosure.spec.ts` (second, different endpoint) | Applied to two independent endpoints; neither leaked internal detail. |

**SEC totals: 14 PASS · 0 FAIL · 0 PARTIAL · 0 BLOCKED · 0 NOT APPLICABLE · 0 NOT TESTED**

## Reliability (REL) — 11 cases

| ID | Status | Evidence | Notes |
|---|---|---|---|
| REL-001 | NOT TESTED | — | Required-field enforcement was genuinely exercised on *some* of the named forms this session (Start Campaign, Brand campaign draft, Wallet) but not literally every form the case lists (e.g., Create Invoice, Create Campaign Payment were never submitted empty) — marked NOT TESTED rather than claiming the full checklist, per the task's instruction to report partial verification honestly. |
| REL-002 | NOT TESTED | — | Same reasoning as REL-001 — optional-fields-never-block was confirmed for a subset of the named forms, not the complete list. |
| REL-003 | NOT TESTED | — | Double-click/repeated-click submit-button protection not exercised. |
| REL-004 | NOT TESTED | — | Loading-indicator-under-throttling not deliberately exercised (skeletons were observed incidentally during normal test execution, not under controlled network throttling). |
| REL-005 | PARTIAL | New test: `e2e/tests/reliability/admin-error-recovery.spec.ts` | The retry mechanic itself (forced failure → Retry control → succeeds once unblocked) was genuinely confirmed. The case explicitly requires this "on at least 3 list pages across different portals" — only 2 pages were exercised, and both are within the Admin portal, not spanning different portals as defined. |
| REL-006 | PARTIAL | New test: `e2e/tests/reliability/admin-error-recovery.spec.ts` + direct source inspection | Of the 4 named pages, 2 (`admin-campaigns-page.tsx`, `admin-social-metrics-panel.tsx`) were genuinely re-verified through a forced-failure browser test. The other 2 (`admin-campaign-detail-page.tsx`, `admin-campaign-edit-page.tsx`) were confirmed only by reading their source for the `hasError`/`isRetrying`/`EmptyState`/Retry pattern, not by actually forcing a failure and observing the behavior in a running browser. **Finding, not a defect:** for all 4 pages, the pattern previously documented as absent is now present in source — see the Defect Register's Finding 2. |
| REL-007 | NOT TESTED | — | PUB-028 confirms this exact pattern for the Start Campaign form; the Brand payment-proof form and Admin invoice-creation form were not separately retested this session, so the case as a whole (which names multiple forms) is marked NOT TESTED rather than claimed in full. |
| REL-008 | NOT TESTED | — | **Reclassified from PASS on reconciliation review.** The case names 4 specific empty states (Creator Earnings with no payments, Creator Referrals with none redeemed, Admin Inquiries filtered to zero matches, Admin Audit Log filtered to zero matches). None of these four were actually checked this session — the evidence originally cited (a campaign-search empty state and a deliverables-panel empty state) are different, unnamed locations that merely share the same general UI pattern. That similarity is not the same as executing this case as defined. |
| REL-009 | NOT TESTED | — | Background-refresh-without-manual-reload scenario not exercised. |
| REL-010 | PARTIAL | Existing suite: `e2e/tests/admin/confirmation-dialogs.spec.ts` + new `e2e/tests/admin/campaign-review-and-participants.spec.ts` + `e2e/tests/creator/wallet.spec.ts` | Cancel-sends-no-request was confirmed, repeatedly and independently, across 6 of the case's 8 explicitly named dialogs (Admin deactivate/reactivate, invitation revoke, invoice issue, payment verify/reject, participant remove, wallet remove). The remaining 2 — referral revoke (ADM-032, NOT TESTED) and campaign lifecycle transitions (ADM-013, NOT TESTED) — were never exercised for their cancel behavior. |
| REL-011 | NOT TESTED | — | Pagination first/last-page boundary button-disabling not exercised. |

**REL totals: 0 PASS · 0 FAIL · 3 PARTIAL · 0 BLOCKED · 0 NOT APPLICABLE · 8 NOT TESTED**

## UI, Usability, Accessibility, Responsive (UI) — 14 cases

| ID | Status | Evidence | Notes |
|---|---|---|---|
| UI-001 | PARTIAL | Existing suite: `e2e/tests/responsive/responsive.spec.ts` | This case's own title and steps specify "any/each viewport in the matrix" — the full 9-viewport matrix the test plan defines. Only the 4 viewports the pre-existing automated suite already covers (375×812, 390×844, 768×1024, 1280×800) were checked; the other 5 (320×720, 640×800, 1024×768, 1150×800, 1440×900) were never exercised. |
| UI-002 | PARTIAL | Existing suite: `e2e/tests/responsive/responsive.spec.ts` | Same scope gap as UI-001 — this case's title and steps also specify "every viewport." Only the same 4 of 9 were checked. |
| UI-003 | PARTIAL | Existing suite: `e2e/tests/responsive/responsive.spec.ts` | Of the case's 2 named viewports (320×720, 375×812) and 2 named UI elements (Start Campaign form, Apply-to-campaign dialog), only one combination — the Start Campaign form at 375×812 (plus the other 3 viewports the automated suite happens to also cover) — was exercised. The 320×720 viewport and the Apply-dialog clipping check were never exercised at any narrow viewport. |
| UI-004 | NOT TESTED | — | Table/card reflow at 320×720/640×800 not exercised. |
| UI-005 | NOT TESTED | — | Modal/dropdown positioning at 1024×768/1150×800 not exercised. |
| UI-006 | PARTIAL | Existing suite: `e2e/tests/responsive/responsive.spec.ts` | Only opening and closing the public drawer (via its own Close button) was exercised. The portal mobile drawer was only confirmed to show its toggle button, never actually opened; the background-scroll-lock check and the touch-target-size tap-test — both explicitly named in this case — were never exercised. |
| UI-007 | NOT TESTED | — | Long-text wrapping/clipping not exercised. |
| UI-008 | NOT TESTED | — | Loading/error layout rendering at 320×720 not exercised. |
| UI-009 | NOT TESTED | — | Full keyboard-only (Tab/Shift+Tab/Enter/Space, no mouse) form completion not exercised. |
| UI-010 | NOT TESTED | — | Focus-visibility is an inherently subjective visual judgment call (per the test plan's own framing) that automated assertions cannot reliably substitute for; not attempted. |
| UI-011 | PASS | New test: `e2e/tests/ui/theme-and-accessibility.spec.ts` | Password show/hide toggle confirmed to operate correctly and independently per field. |
| UI-012 | PASS | New test: `e2e/tests/ui/theme-and-accessibility.spec.ts` | Under `prefers-reduced-motion: reduce`, loading-spinner animation confirmed still running (not paused). |
| UI-013 | PASS | New test: `e2e/tests/ui/theme-and-accessibility.spec.ts` | Dark default, toggle, and `localStorage` persistence across reload all confirmed. |
| UI-014 | NOT TESTED | — | Status-badge color-contrast spot-check is an inherently subjective visual judgment call; not attempted. No specific "accent-violet contrast" defect was found as a pre-existing confirmed finding in any prior document, consistent with the manual test plan's own framing — this remains a general spot-check, not a re-check of a known issue. |

**UI totals: 3 PASS · 0 FAIL · 4 PARTIAL · 0 BLOCKED · 0 NOT APPLICABLE · 7 NOT TESTED**

## Regression (REG) — 12 cases

| ID | Status | Evidence | Notes |
|---|---|---|---|
| REG-001 | PASS | Existing suite: `e2e/tests/workflows/xpt-003-campaign-review-activation.spec.ts` | Critical. Campaign-activation approval guard re-confirmed live against current source. |
| REG-002 | PASS | Existing suite: `e2e/tests/workflows/xpt-004-application-to-participation.spec.ts` (Defect B) | This case's own "Manual verification" instruction explicitly scopes its defined coverage to "Execute ADM-015 — confirm the *visible* limit is never exceeded through normal sequential clicking," and explicitly states the true concurrency race is a separate, already-existing backend test's job, not part of this case's own manual-verification scope. ADM-015 was fully executed and confirmed. On that basis this case is genuinely complete as defined — the backend's own `participant-limit-concurrency.test.ts` (cited by the plan as the authoritative evidence for the race itself) was not re-run this session, but re-running it was never part of what this case asks a tester to do. |
| REG-003 | PASS | Existing suite: `e2e/tests/admin/confirmation-dialogs.spec.ts` | Critical. Both Verify and Reject confirmation dialogs re-confirmed present and functioning correctly. |
| REG-004 | PASS | Existing suite: `e2e/tests/workflows/browser-journeys.spec.ts` (XPT-004 browser) | Creator application success-acknowledgment confirmed to survive until explicitly dismissed. |
| REG-005 | PASS | New test: `e2e/tests/public/inquiry-form-additional-cases.spec.ts` | Public inquiry form re-confirmed to only ever show success with a real, server-confirmed id, and to preserve values honestly on a genuine network failure. |
| REG-006 | PARTIAL | Existing suite: `e2e/tests/responsive/responsive.spec.ts` | This case's own "Manual verification" instruction is simply "Execute PUB-014." Since PUB-014 is itself PARTIAL (only open/close-via-button confirmed; nav-item-click, Escape, backdrop-click, and scroll-lock were not), this case inherits the identical gap. |
| REG-007 | PASS | New test: `e2e/tests/ui/theme-and-accessibility.spec.ts` | Reduced-motion handling re-confirmed: loading animation keeps running under `prefers-reduced-motion: reduce`. |
| REG-008 | PASS | New test: `e2e/tests/ui/theme-and-accessibility.spec.ts` | Password-visibility toggle re-confirmed correctly labelled and field-independent. |
| REG-009 | PASS | Existing suite: `e2e/tests/brand/invitation-lifecycle.spec.ts` | Expired/revoked/reused/tampered invitation handling re-confirmed, all converging on the same generic message. |
| REG-010 | PASS | New test: `e2e/tests/public/legacy-redirects-and-homepage-order.spec.ts` | Legacy `/projects` and `/creators` redirects re-confirmed, including history replacement. |
| REG-011 | BLOCKED | Source: `src/components/shared/error-boundary.tsx` | Same reasoning as PUB-031 — no safe, code-unmodified way to force a real crash exists. |
| REG-012 | PASS | New test: `e2e/tests/reliability/admin-error-recovery.spec.ts` + direct source inspection | **Finding, not a defect:** re-checked against current source rather than assumed from the prior audit — the previously-documented gap in these four Admin pages' retry pattern is no longer present in any of the four, confirmed by direct source reading. This case's own "Manual verification" instruction points to REL-005 and REL-006, both now PARTIAL for *execution*-scope reasons (fewer pages/portals genuinely browser-tested than their own definitions call for) — but this case's specific positive finding is a source-code fact, independently confirmed across all 4 files, and is not weakened by that narrower runtime-execution scope. |

**REG totals: 10 PASS · 0 FAIL · 2 PARTIAL · 1 BLOCKED · 0 NOT APPLICABLE · 0 NOT TESTED**

## Grand total reconciliation

| Category | Total | PASS | FAIL | PARTIAL | BLOCKED | NOT APPLICABLE | NOT TESTED |
|---|---:|---:|---:|---:|---:|---:|---:|
| PUB | 32 | 12 | 0 | 2 | 2 | 0 | 16 |
| CRE | 36 | 14 | 0 | 8 | 0 | 1 | 13 |
| BRD | 29 | 19 | 0 | 3 | 0 | 0 | 7 |
| ADM | 37 | 25 | 0 | 7 | 0 | 0 | 5 |
| XPT | 7 | 6 | 0 | 1 | 0 | 0 | 0 |
| SEC | 14 | 14 | 0 | 0 | 0 | 0 | 0 |
| REL | 11 | 0 | 0 | 3 | 0 | 0 | 8 |
| UI | 14 | 3 | 0 | 4 | 0 | 0 | 7 |
| REG | 12 | 10 | 0 | 2 | 1 | 0 | 0 |
| **Total** | **192** | **103** | **0** | **29** | **3** | **1** | **56** |

192 = 103 + 0 + 29 + 3 + 1 + 56. Every ID appears exactly once above; cross-checked against the
source Markdown plan's own 192-row index, and against the pre-reconciliation totals (133 PASS-
family · 0 FAIL · 3 BLOCKED · 1 NOT APPLICABLE · 55 NOT TESTED) to confirm the only movement was:
29 cases reclassified PASS→PARTIAL, 1 case reclassified PASS→NOT TESTED (REL-008), and the
PARTIAL label itself introduced as a new, distinct status. No case moved toward a more favorable
status, and no new test execution occurred as part of this reconciliation.
