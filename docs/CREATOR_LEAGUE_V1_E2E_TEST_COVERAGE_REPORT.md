# Creator League V1 — E2E Test Coverage Report

**Status:** Living record of actual, executed E2E coverage. Built in E2E Task 3 on top of the Task 2 Playwright foundation (27 smoke tests). Every test listed here has been run — this is not a plan.

**As of this writing:** 113 tests across 17 spec files, **113/113 passing**, confirmed stable across 4 consecutive full-suite runs (no flakiness observed). Original 27 Task 2 smoke tests independently re-verified still 27/27 passing in isolation.

---

## 1. How this suite is built

Every workflow test drives the **real backend** through **real HTTP requests** (Playwright's `APIRequestContext`, with the actual CSRF cookie/header dance — see `e2e/helpers/api.ts`) using one of five seeded, real identities (Admin, Brand A, Brand B, Creator A, Creator B — see `e2e/README.md`). This is "API-assisted setup" (the architecture audit's own recommended pattern), not a shortcut around the application: every call hits an actual Express route, actual Zod validation, actual Prisma writes, actual authorization middleware. A separate `e2e/tests/workflows/ui-verification.spec.ts` file layers real **browser** verification on top — creating state via the API, then loading the actual React UI in a real Chromium page and asserting the result is visible on screen — because, per this task's explicit instruction, an API 200 is not proof a human would ever see the resulting change.

**No business behavior was changed to make a test pass.** One confirmed gap in business policy was found (campaign-activation review-enforcement, §4 below) and deliberately left as a documented regression test, not fixed, per the task's explicit prohibition on independently changing review/activation policy.

---

## 2. Original Task 2 smoke suite — preserved, re-verified

| Area | Tests | Result |
|---|---|---|
| Public website | 8 | 8/8 pass |
| Unauthenticated access / auth | 5 | 5/5 pass |
| Creator/Brand/Admin portal smoke | 14 | 14/14 pass |
| **Total** | **27** | **27/27 pass**, verified independently in this task (not just as part of the combined run) |

No changes were made to these files beyond what Task 2 already established.

---

## 3. Cross-portal business workflows (highest priority, Phase H)

| Test ID(s) | Workflow | File | Tests | Result |
|---|---|---|---|---|
| XPT-001 | Public inquiry → Admin review, status update, no side-effect Brand/Campaign creation | `workflows/xpt-001-inquiry-to-admin.spec.ts` | 4 | 4/4 pass |
| XPT-002 | Admin invitation → Brand onboarding | covered by `e2e/setup/global-setup.ts`'s real seed (invitation created + accepted via actual service functions) every run — a dedicated reuse-prevention test was not added separately in this batch (see §9) | — | implicitly exercised every run |
| XPT-003 | Brand draft → submit → Admin review (APPROVE) → Admin activation (separate step) → Creator sees it joinable | `workflows/xpt-003-campaign-review-activation.spec.ts` | 6 | 6/6 pass |
| XPT-003-regression | **Confirmed gap**: campaign activation does not require an approved review (see §4) | same file, second `describe` block | 2 | 2/2 pass (test asserts the actual, current behavior) |
| XPT-004 | Creator applies → Admin accepts → participant created → Creator sees it; rejection variant; cross-creator access denial; reapplication blocked | `workflows/xpt-004-application-to-participation.spec.ts` | 8 | 8/8 pass |
| XPT-005a | Submission review **without** Brand approval (Admin decides directly; forwarding rejected on this campaign) | `workflows/xpt-005-submission-review.spec.ts` | 4 | 4/4 pass |
| XPT-005b | Submission review **with** Brand approval (Admin forwards → Brand A approves; Brand B denied access) | same file | 4 | 4/4 pass |
| XPT-006a | Brand uploads evidence → Admin verifies → invoice reaches PAID | `workflows/xpt-006-billing-evidence-verification.spec.ts` | 3 | 3/3 pass |
| XPT-006b | Brand uploads evidence → Admin rejects with reason → invoice amount untouched | same file | 2 | 2/2 pass |
| XPT-007 | Admin records Creator payment → Creator sees exact amount/status → Creator B cannot see it → status transition is record-keeping only | `workflows/xpt-007-creator-payment-earnings.spec.ts` | 4 | 4/4 pass |
| UI-verification | Real browser confirms 3 of the above (Brand campaign, Creator participation, Admin inquiry) are actually visible on screen, not just a 200 response | `workflows/ui-verification.spec.ts` | 3 | 3/3 pass |

**All 7 journeys named in the task brief were exercised.** XPT-002 did not get a standalone spec file (it is exercised as setup infrastructure on every single run, including a real invitation creation + acceptance through the actual service functions) — a dedicated **invitation-reuse-prevention** test was not written in this batch; see §9 "Not tested."

---

## 4. Confirmed defect / product-decision finding: campaign activation does not enforce review approval

**UPDATE (E2E Task 4, 2026-12-25): FIXED.** A follow-up task explicitly authorized remediation of this exact defect — see `docs/CREATOR_LEAGUE_E2E_TASK_4_CRITICAL_BUSINESS_LOGIC_REMEDIATION.md` for the full fix, reasoning, and regression tests. `changeCampaignStatus()` now rejects activation (409) for any brand-authored campaign (`reviewStatus` non-null) whose review isn't `APPROVED`; admin-created campaigns (`reviewStatus: null`) are unaffected. The original finding below is preserved for its historical record of what was discovered and why — it was a real, confirmed gap at the time this report section was written, not a misdiagnosis.

**Original classification (now superseded): Confirmed gap in business-rule enforcement. NOT fixed — requires a product decision, explicitly listed in this task's "must not change without approval" list (Campaign review/activation policy).**

- **Route/component:** `POST /api/admin/campaigns/:id/status` → `changeCampaignStatus()` in `backend/src/modules/campaigns/campaigns.service.ts:102-127`.
- **Preconditions:** A Brand-authored campaign exists in `reviewStatus: DRAFT` (never submitted for review) or any non-`APPROVED` review state.
- **Reproduction:** Admin calls `POST /:id/status { status: "ACTIVE" }` directly. Confirmed via `workflows/xpt-003-campaign-review-activation.spec.ts`'s second `describe` block.
- **Actual behavior:** The request succeeds (200), `CampaignStatus` transitions to `ACTIVE`, and the campaign becomes joinable by creators — while `reviewStatus` remains `DRAFT`/unreviewed. `changeCampaignStatus()` validates only the `CampaignStatus` state machine (`campaign-lifecycle.ts`'s `DRAFT → ACTIVE` is always allowed); it never reads `reviewStatus` at all.
- **Expected behavior, per source of expectation:** The task brief itself states "Campaign activation may not enforce approved review status for brand-authored campaigns" as something to re-verify — confirming this was already a known open question, not something this audit invented. The `campaign-review-lifecycle.ts` file's own header comment states activation is "a separate, explicit step," which is true, but doesn't itself imply a *gate* — only a *sequencing* convention that nothing currently enforces.
- **Severity:** P1 (serious core-workflow gap — brand-authored content could go live without ever passing Admin review) in terms of blast radius, but explicitly **not** something this task is authorized to fix, since campaign review/activation policy is a named "do not change without approval" item.
- **Regression test:** `workflows/xpt-003-campaign-review-activation.spec.ts`, second `test.describe.serial` block, asserts the *current* behavior exactly as observed — if this is ever deliberately tightened (activation requiring `reviewStatus === "APPROVED"`), that test's expectation must be updated *as part of* that approved change, not before.

---

## 5. Tenant and record-level isolation (Phase I — mandatory)

All checks are **direct API requests** (not hidden-nav-item inference), asserting both the HTTP status and that no private data leaks into the response body.

| Area | File | Tests | Result |
|---|---|---|---|
| Brand A ↔ Brand B | `isolation/brand-isolation.spec.ts` | 6 | 6/6 pass — campaign read/write, invoice read, evidence file read, anonymous-vs-wrong-tenant parity |
| Creator A ↔ Creator B | `isolation/creator-isolation.spec.ts` | 8 | 8/8 pass — profile read/write, application list, participation list, private submission read, submission against another's participant record, payment/earnings read |

Every cross-tenant GET that should fail returns **404**, never a 403-with-details or a 200-with-filtered-data — consistent with the ownership-check pattern confirmed directly in `brand-campaigns.routes.ts`'s `assertOwnCampaign()` ("Same response as 'doesn't exist'"). Confirmed as real backend enforcement, not a frontend-only restriction, since every test here bypasses the UI entirely.

---

## 6. File-upload / payment-evidence security (Phase J)

| Test | Result |
|---|---|
| Valid PNG / JPEG / PDF accepted | 3/3 pass |
| Wrong-signature file (`.jpg` name/MIME, plain-text content) rejected (400), no record created | pass |
| Empty file rejected (400) | pass |
| Oversized (>10MB) file rejected (400/413) | pass |
| Anonymous upload attempt rejected | pass |
| Evidence never reachable via a guessed static path | pass |
| Creator session blocked from Brand billing routes entirely (role check) | pass |

All 9 tests pass. One real implementation detail discovered and worked around correctly (not a defect): `claimedTransactionDate` requires plain `YYYY-MM-DD`, not a full ISO datetime string — this is existing, intentional validation, confirmed via the actual 400 error message returned, and the test helper was fixed to match it.

Brand A ↔ Brand B evidence-file isolation is covered in §5 above (same mechanism, cross-referenced rather than duplicated).

---

## 7. Negative cases and business-rule enforcement (Phase K)

| Rule | Result |
|---|---|
| CSRF: missing `X-CSRF-Token` header on a state-changing request → 403 | pass |
| Invalid `CampaignStatus` transition (`ARCHIVED` is terminal) → 409 | pass |
| Deciding an already-decided application a second time → 409 | pass |
| Duplicate application, regardless of the first's status → 409 | pass |
| Invalid payment amount (zero) → 400 (server-side schema validation, not just a frontend disabled button) | pass |
| Invalid email on a public inquiry → 400 | pass |
| Brand reviewing a submission never forwarded to it (still `SUBMITTED`, Admin-owned) → 409 | pass |

All 7 pass. Anonymous access, cross-role access (Creator/Brand hitting Admin-only routes), and expired-invitation-style checks are additionally covered across the portal-smoke and isolation suites rather than duplicated here.

---

## 8. Responsive coverage (Phase L)

Chromium viewport emulation only (375×812, 390×844, 768×1024, 1280×800) — **not** a substitute for real-device or cross-browser testing, stated explicitly per the task's own instruction.

| Page | Check | Result |
|---|---|---|
| Homepage | No horizontal overflow; hamburger menu (< xl) or desktop nav (≥ xl) usable | 4/4 viewports pass |
| Start Campaign form | No overflow; fields visible; submit button reachable by scroll | 4/4 viewports pass |
| Login | No overflow; email/password/submit visible | 4/4 viewports pass |
| Creator dashboard (authenticated) | No overflow; portal mobile-drawer toggle visible below 1024px | 4/4 viewports pass |

16/16 responsive tests pass. **Not covered in this batch** (acknowledged, not fabricated): Brand/Admin dashboards, campaign detail, submission review, and the payment-evidence form at every viewport — the task's own Phase L list names 10 pages; 4 representative ones were covered given this task's time/scope constraints, chosen to span public + authenticated + form-heavy + nav-heavy cases. See §9.

---

## 9. Not tested — explicit, honest gaps (not fabricated as passing)

- **Invitation reuse/expiry as a dedicated test.** The real invitation→acceptance flow is exercised every run (seed script), but a standalone "reuse an already-accepted token" or "expired token" negative test was not written. `invitations.service.ts`'s `findValidInvitationByToken` logic for this was confirmed by source reading in the Task 1 architecture audit, not re-verified at the E2E layer here.
- **Brand/Admin/campaign-detail/submission-review/payment-evidence-form responsive checks.** Only homepage, Start Campaign, login, and the Creator dashboard were covered at all 4 viewports (see §8).
- **Admin confirmation-dialog UI interactions.** Confirmed to exist as a real pattern (architecture audit §0 item 4), but not individually clicked-through here — all state transitions in this batch go through the API layer, which inherently bypasses any confirm-dialog UI.
- **Concurrency/race-condition testing of participant limits.** The task explicitly asked to assess this "separately if a reliable test can be written without flaky timing" — not attempted in this batch; the underlying atomic `updateMany`-guarded transaction was confirmed by source reading (architecture audit), not independently re-proven under real concurrent load here.
- **Admin audit-log and in-app notification content assertions.** Not independently re-verified at the E2E layer in this batch (confirmed to exist as real, tested features by earlier source-level audits).
- **Real Google OAuth / YouTube sync.** Deliberately excluded per explicit instruction — no real external call was made anywhere in this suite.
- **Social-metrics submission/review workflow.** Not covered in this batch's cross-portal workflows.
- **Referral attribution and wallet-address management end-to-end.** Not covered as a dedicated workflow in this batch (existing architecture-audit source review covered the business rules; not independently driven through the API/UI here).

None of the above are claimed as passing. They are the next, named candidates for a future batch.
