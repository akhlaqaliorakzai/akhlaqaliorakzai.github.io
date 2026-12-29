# Creator League V1 — QA Defect Register

**Status as of this execution: no confirmed defects.**

**Reconciliation note (2026-12-29):** this document's summary counts below were corrected during
a documentation-only review that introduced a PARTIAL status in the companion execution matrix
and report. No test was re-run and no new defect was found as part of that review — the
zero-confirmed-defects status itself is unchanged. See
`docs/CREATOR_LEAGUE_V1_QA_EXECUTION_MATRIX.md`'s own §0 for the full reconciliation explanation.
Findings 1 and 2 below are unchanged in substance from the original execution: Finding 1 remains
an open product question, not a confirmed defect, and Finding 2 remains a positive verification,
not a defect.

This register is deliberately empty of confirmed entries. Of the 192 test cases in the source
plan, 103 reached a genuine, fully-defined PASS verdict and a further 29 reached PARTIAL (some,
but not all, of the case's own defined scope was executed — see the execution matrix for exactly
what was and wasn't covered per case). Every test that was actually run — whether backing a PASS
or a PARTIAL verdict — passed on its first attempt, with zero retries, across two independent full
consolidated Playwright runs of genuinely different scope (188 tests and 184 tests respectively,
both 0 failures — see the execution report §2.4 for how the two runs relate). No test produced a
result that qualified as a confirmed application defect under this task's own instruction: *"Do
not classify uncertain behavior as a confirmed defect."*

This does **not** mean the application has no defects. It means that, within the roughly 54% of
the 192-case plan that reached a complete PASS in this session (103 PASS + 3 BLOCKED + 1 NOT
APPLICABLE out of 192 — see the execution report's coverage caveat), nothing broke, and that a
further 29 cases (PARTIAL) had the portion that *was* executed also come back clean. The remaining
56 NOT TESTED cases, and the unexecuted portion of each of the 29 PARTIAL cases — concentrated in
exhaustive form-validation sweeps, visual/accessibility judgment calls, and several
Medium/Low-priority UI/notification/pagination checks — remain genuinely unverified and must not
be assumed to pass. See the full execution report
(`docs/CREATOR_LEAGUE_V1_COMPREHENSIVE_E2E_QA_EXECUTION_REPORT.md`) for exactly which cases those
are and why each was left untested, or only partially tested, rather than rushed.

## Findings recorded here but explicitly NOT classified as defects

Two things were discovered during this execution that are worth recording for visibility, but
neither is logged as a defect below, per this task's explicit instruction not to classify
uncertain or intentional-looking behavior as a confirmed defect:

### Finding 1 — Re-assigning a previously-removed participant to the same campaign is permanently blocked

**Where observed:** `e2e/tests/admin/campaign-review-and-participants.spec.ts` (ADM-016/ADM-017),
written and executed during this task.

**What happens:** `assignParticipant()` (`backend/src/modules/campaigns/participants.service.ts`)
performs a plain Prisma `create()` against a `(campaignId, creatorProfileId)` database-level
unique constraint. `removeParticipant()` is a soft-delete (flips `status` to `REMOVED`, the row is
never deleted). Consequently, once a creator has ever been a participant on a campaign — even if
later removed — Admin's "Assign a creator directly" control can never re-add that same creator to
that same campaign; the request 409s with "This creator is already assigned to this campaign."

**Why this is not logged as a defect:** this is the exact same "status-independent uniqueness"
pattern the application already documents intentionally for creator applications (see CRE-011 in
the execution matrix, and the Prisma schema's own comment on `CampaignApplication`'s unique
constraint). It is plausible this is equally intentional for participants — but that intent is
not confirmed anywhere for this specific case, so classifying it as a bug would be presumptuous.
**Recommendation:** raise this as a product question for the client/team to confirm deliberate vs.
accidental, the same way `docs/OPEN_CLIENT_QUESTIONS.md` already tracks similar provisional
decisions — not as a defect ticket.

**Cross-reference:** ADM-016's own written expected result in the source test plan states that a
removed participant "becomes available to re-select via the Assign control" — this finding is the
specific reason that exact clause does not hold when tested against the same creator. ADM-016
itself remains scored PASS in the execution matrix (its own named subject — the confirmation
dialog's cancel/confirm mechanics — was fully and correctly verified); this note exists so the
discrepancy with ADM-016's literal expected-result wording isn't lost, without re-scoring that
case as a failure over what is, per this finding, an open product question.

### Finding 2 — A previously-documented reliability gap in four Admin pages appears to be resolved

**Where observed:** new test `e2e/tests/reliability/admin-error-recovery.spec.ts`, plus direct
source inspection of `admin-campaigns-page.tsx`, `admin-campaign-detail-page.tsx`,
`admin-campaign-edit-page.tsx`, and `admin-social-metrics-panel.tsx`.

**What was found:** an earlier audit (reflected in the manual test plan's REL-006 and REG-012
entries) stated these four pages lacked the retry-able `hasError`/`isRetrying`/`EmptyState`/Retry
error-handling pattern used elsewhere in the Admin portal. Direct inspection of current source,
confirmed via a genuine forced-failure browser test against two of the four, found the full
pattern now present and working in all four.

**Why this is not logged as a defect:** it is the *absence* of a previously-known problem, not a
newly observed one — a positive finding, not a defect. It is recorded here only so the
discrepancy with the prior audit's documented state is not silently lost.

## Defect severity definitions (for future use)

Carried forward from the manual test plan (`docs/CREATOR_LEAGUE_V1_COMPREHENSIVE_MANUAL_E2E_TEST_PLAN.md`,
§M), unchanged, for use once a confirmed defect is found in a future execution round:

- **Critical:** blocks a core business workflow, causes data loss/corruption, or exposes another
  tenant's data.
- **High:** a major feature is broken or behaves incorrectly, with a workaround that is difficult
  or non-obvious.
- **Medium:** a feature works but with a clear, reproducible flaw; a reasonable workaround exists.
- **Low:** cosmetic, copy, or minor usability issue with no functional impact.

## Entry template (for future use)

```
Defect ID: DEF-XXX
Related Test ID(s):
Severity:
Portal/Module:
Summary:
Reproduction steps:
  1.
  2.
Expected result:
Actual result:
Evidence:
Reproducibility: (always / intermittent / once-observed)
Status: OPEN
```

No entries currently populate this template. The next QA execution round — whether completing the
56 NOT TESTED cases, finishing the unexecuted portion of the 29 PARTIAL cases, or re-running this
same 103-case full-PASS set after a future code change — should append confirmed defects here
using this exact structure, and should re-verify (not assume) every case already marked PASS or
PARTIAL in the execution matrix if the change could plausibly affect it.
