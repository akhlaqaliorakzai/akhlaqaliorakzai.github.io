# Brand Billing & Manual Payment Verification (Phase 8)

Status: **implemented and tested**, not a proposal. V1 as specified: manual bank transfers only.
The platform records invoices, evidence, and admin-verified payments — it never moves money,
never talks to a bank API, and never auto-confirms a brand's claim. Every dollar figure a brand or
admin sees is computed live from real `Invoice`/`IncomingPayment` rows, never hardcoded.

## 1. Why this is a separate financial flow

This is the **second**, deliberately unrelated money-flow in the app. The first — Phase 4's
Creator wallets/payouts (`Payment`, `Wallet` models) — pays creators *out*. Phase 8 is brands
paying the platform *in*. They share no models, no services, and no routes. A brand can never see
or touch a creator's payout records, and a creator can never see or touch a brand's invoices —
enforced by role checks on every route (`requireRole("BRAND")` / `requireRole("ADMIN")`), not just
by what the frontend nav shows. `Campaign.totalBudget` (Phase 2) stays purely informational — an
invoice is never generated from it. Admin manually sets the real commercial amount.

## 2. Schema (`backend/prisma/schema.prisma`, migration `20261222020000_add_brand_billing_payments`)

- **`Invoice`** — `invoiceNumber` (sequential `INV-{year}-{0001}`, unique, generated server-side —
  never client-supplied), `brandId`, optional `campaignId`, `currency`, `totalAmountCents`,
  `description`, `status`, `issueDate`/`dueDate`, `issuedAt`, `voidedAt`/`voidReason`,
  `supersedesInvoiceId` (self-referential, for void-and-reissue — see §4), `createdByUserId`.
  `amountPaidCents` / `outstandingCents` / the effective status are **never stored** — see §5.
- **`InvoiceLineItem`** — `description`, `quantity`, `unitAmountCents`, `totalAmountCents`,
  `sortOrder`. An invoice has either line items or one flat `totalAmountCents`, never neither.
- **`UploadedFile`** — one row per evidence file: randomized `storageKey`, `originalName` (never
  trusted for anything but display), sniffed `mimeType`, `sizeBytes`, `uploadedByUserId`.
- **`PaymentSubmission`** — a brand's *claim* of having transferred money: `invoiceId`,
  `amountCents`, `currency`, `claimedTransactionDate`, `paymentMethod`, `transactionReference`,
  `brandNotes`, `evidenceFileId` (required, unique — one file per submission), `status`,
  `adminNotes`, `reviewedByUserId`/`reviewedAt`.
- **`IncomingPayment`** — the *confirmed* record, created only by admin verification or a direct
  admin entry: `invoiceId`, `submissionId` (nullable, **`@unique`** — the DB-level guarantee that a
  submission can never be verified twice, independent of any application-level check),
  `amountCents`, `currency`, `receivedAt`, `paymentMethod`, `transactionReference`,
  `recordedDirectly` (true when there was no prior brand submission), `verifiedByUserId`.
- **`BankInstructions`** — one row per currency (`currency` unique), admin-managed, never seeded
  with invented data (see §7).
- `InvoiceStatus`: `DRAFT, UNPAID, PARTIALLY_PAID, PAID, VOID` — **`DRAFT` is this phase's own
  addition**, not in the client's original five. The spec asks for "edit eligible draft invoices"
  and "issue invoices" as distinct admin actions, which requires a real pre-issuance state the
  brand never sees (`listInvoicesForBrand` excludes it unconditionally). `OVERDUE` is never a
  fifth stored value — see §5.
- `PaymentSubmissionStatus`: `SUBMITTED, UNDER_REVIEW, VERIFIED, REJECTED`.
- Nine new `AuditAction` values, five new `NotificationType` values (see §8/§9).

## 3. Invoice lifecycle

`DRAFT →(issue)→ UNPAID →(verified payments accumulate)→ PARTIALLY_PAID → PAID`, with `VOID`
reachable from any non-`VOID` state. Only a `DRAFT` invoice can be edited
(`invoice-lifecycle.ts#isDraftEditable`) or deleted-in-spirit (there's no delete — void is the only
terminal action, always with a required reason, always audit-logged). **Once an invoice has any
verified payment, its financial terms are frozen** — `updateInvoice` only runs for `DRAFT`, full
stop, so there's no path to quietly rewrite a total after money has been verified against it. The
documented correction path is void-and-reissue: void the wrong invoice (reason required), create a
new one with `supersedesInvoiceId` pointing at it. The lineage is visible but nothing about voiding
the original touches its own already-verified payment history.

## 4. Payment submission & verification lifecycle

A brand submits proof (`SUBMITTED`) → admin optionally moves it to `UNDER_REVIEW` → admin either
**rejects** (reason required, submission's own status changes, invoice's paid/outstanding amounts
and status are mathematically untouched — rejection never consumes or references
`amountPaidCents`) or **verifies** (admin can correct the brand's claimed amount/date/method before
confirming — the verified `IncomingPayment` doesn't have to exactly mirror the submission). Partial
payments are first-class: `computeStatusFromPaid()` compares the live sum of verified
`IncomingPayment` rows against the invoice total and returns `PARTIALLY_PAID` or `PAID`
accordingly; a second submission completing the balance flips the status again on its own
verification, no separate admin action needed.

Duplicate verification is blocked twice: an application-level check (submission already
`VERIFIED` → `409`) for the common case, and underneath it the real guarantee —
`IncomingPayment.submissionId` is `@unique`, so even a genuine race condition surfaces as a caught
`P2002` converted to a clean `409`, never a duplicate row. `verifySubmission` runs the
create-`IncomingPayment` + update-submission + recompute-invoice-status sequence inside one
`prisma.$transaction` — partial failure can't leave the invoice and the submission disagreeing
with each other.

Admin can also record an `IncomingPayment` with no prior `PaymentSubmission`
(`recordedDirectly: true`) for money that arrived with no brand-initiated proof — the UI
(`RecordDirectPaymentDialog`) labels this explicitly as admin-recorded, never blended visually with
a brand-verified submission.

## 5. Computed, never stored

Three values are deliberately absent as real columns and computed at read time instead:

- **`amountPaidCents` / `outstandingCents`** — live `prisma.groupBy`/`aggregate` over verified
  `IncomingPayment` rows (batched for list views), so there is no second running total that could
  drift from the real sum of confirmed payments. Matches this codebase's existing convention for
  campaign/earnings dashboards (`campaigns/dashboards.service.ts`,
  `getOwnEarningsSummary`) — nothing here is a new pattern.
- **`effectiveStatus`'s `OVERDUE`** — never a fifth `InvoiceStatus` enum value. Computed in
  `invoice-lifecycle.ts#computeEffectiveStatus` by comparing `dueDate` to `now()` whenever the
  stored status is `UNPAID`/`PARTIALLY_PAID`. This mirrors the exact "expired-on-read" pattern
  Phase 6 established for `BrandInvitation` — reused rather than reinvented, and avoids needing any
  cron/background-job infrastructure (which doesn't exist in this project and wasn't asked for).
- **Per-currency totals** — `mergeCurrencyTotals()` groups every aggregate by `currency` before
  summing, for both the admin finance overview and the brand billing overview. Summing invoiced
  amounts across different currencies into one number would be financially meaningless, so neither
  overview ever does it.

## 6. API routes

All mutating routes are behind `requireAuth` + `requireRole`, applied once at the router level
(`adminBillingRouter.use(...)` / `brandBillingRouter.use(...)`), not per-route — there is no route
under either router reachable without the correct role.

**Admin** (`/api/admin/billing`, `requireRole("ADMIN")`):
`GET /overview`, `GET`/`POST /bank-instructions`, `GET /submissions`,
`POST /submissions/:id/under-review`, `POST /submissions/:id/reject`,
`POST /submissions/:id/verify`, `GET /submissions/:id/evidence`, `POST /payments/direct`,
`GET`/`POST /`, `GET`/`PATCH /:id`, `POST /:id/issue`, `POST /:id/void`.

**Brand** (`/api/brands/billing`, `requireRole("BRAND")`):
`GET /overview`, `GET /bank-instructions/:currency`, `GET /`, `GET /:id` (returns
`{ invoice, submissions }`), `POST /:id/submissions` (multipart, field name `evidence`),
`GET /:id/submissions/:submissionId/evidence`.

Every brand route resolves `brandId` via `getOwnBrandProfileIdOrThrow(req.user!.id)` — **the
session, never a client-submitted `brandId`**, matching the existing pattern used everywhere else
in this codebase. `getInvoiceForBrandOrThrow` 404s (not 403s) on a wrong-brand or still-`DRAFT`
invoice id, so a brand probing sequential/guessed ids learns nothing about what exists.

## 7. Evidence storage & security

Files are uploaded via `multer.memoryStorage()` — **never written to disk until the real bytes are
sniffed**, so a malicious upload never touches the filesystem even transiently.
`sniffEvidenceFileType()` (`backend/src/utils/file-signature.ts`) checks magic bytes
(JPEG `ffd8ff`, PNG `89504e47...`, `%PDF`) against the actual buffer — never the client-supplied
filename or `Content-Type` header. A rejected file never creates a `PaymentSubmission` or
`UploadedFile` row at all (verified in browser QA: a `.png`-named text file is rejected at the
`400` with "Unsupported or unrecognized file," nothing persisted).

Accepted files are saved under `backend/storage/payment-evidence/` (gitignored, outside any
`express.static` path — this app has zero `express.static()` calls anywhere) with a server-generated
`randomUUID()` filename; `resolveStoragePath()` validates the stored key against a strict regex and
re-checks `path.dirname(resolved) === STORAGE_ROOT` before any read, closing path traversal even if
a key were ever malformed. The only way to retrieve a file is through an authenticated, ownership-
checked route (`streamEvidenceForAdmin` / `streamEvidenceForBrand`) that streams bytes through the
response with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff` — never
`inline`, so a browser never executes/renders an uploaded file as active content even if someone
got a direct link to the endpoint. `streamEvidenceForBrand` re-validates that the invoice belongs to
the calling brand before ever touching the file — confirmed in browser QA (§10) that Brand B cannot
retrieve Brand A's evidence by substituting ids in its own session's request.

If existing storage infrastructure had existed in this project it would have been reused; it
didn't, so this local-disk abstraction was built with the explicit, documented path to swap in a
real private object store later (every call site goes through `file-storage.ts`'s three functions —
swapping the implementation doesn't touch route/service code).

**Update (Netlify Functions deployment readiness):** that swap has happened. `file-storage.ts` now
picks one of two backends at runtime via `env.STORAGE_DRIVER` — `"local"` (default, unchanged
behavior above, required for local dev and the test suite, neither of which has or needs Netlify
credentials) or `"netlify-blobs"` (Netlify's own free, site-wide persistent object store via
`getStore()`, set only in the deployed Netlify Function's own environment, which has no persistent
local filesystem at all). `MAX_EVIDENCE_FILE_BYTES` was reassessed from 10 MB down to 4 MB to stay
safely under Netlify classic Functions' ~6 MB response ceiling once base64 encoding (~1.33x) is
applied to a binary download. A missing object under either driver (including the three
pre-existing local-disk-only records that were never and will never be copied into Blobs) now
surfaces as a clean `404 "This file is no longer available."`, never a crash or fabricated content.
See `backend/tests/file-storage.test.ts` (local driver) and `backend/tests/file-storage-blobs.test.ts`
(netlify-blobs driver, `@netlify/blobs` fully mocked — no real credentials or network ever used).

## 8. Bank transfer instructions

Admin-managed per currency (`BankInstructions`, `currency` unique). **No account was invented** —
the table starts empty, and `BankInstructionsCard` (brand-facing) shows "Payment instructions
unavailable... contact the platform administrator" until an admin configures a real one. Verified
in browser QA: before configuration the brand sees that exact message; after admin adds USD
instructions, the brand's invoice detail page shows them matched to that invoice's currency.
Different currencies can have entirely different receiving accounts (`getBankInstructionsForCurrency`
looks up by the invoice's own `currency`), since the model is per-currency from the start.

## 9. Notifications

Reuses the existing `Notification` model and `createNotification`/`notifyAdmins` utils (never
throw, so a notification failure can't break a financial transaction). Five new
`NotificationType` values: `INVOICE_ISSUED`, `INVOICE_VOIDED` (with reason), `PAYMENT_VERIFIED`,
`PAYMENT_REJECTED` (with reason) → the owning brand's users; `PAYMENT_SUBMISSION_CREATED` → every
admin. No notification ever reaches an unrelated brand or a creator.

## 10. Audit trail

Nine new `AuditAction` values cover invoice create/issue/update/void, submission create/review,
payment verify/reject, and bank-instruction changes. Every write goes through the existing
`writeAuditLog()` (actor, action, target type/id, metadata, never throws). Audit metadata for bank
instruction changes records only the **currency**, never the account number/IBAN/SWIFT — no
banking credential or uploaded file content is ever logged, per the explicit requirement.

## 11. Security verification (automated + manual browser QA)

**Backend tests** (`backend/tests/billing-invoices.test.ts`,
`billing-payments.test.ts`, `billing-evidence.test.ts` — 48 new tests, 338/338 passing across the
whole backend suite): invoice creation/validation, draft-edit-allowed vs. issued-edit-blocked,
issue/void/cannot-re-void/void-and-reissue, brand isolation (own-invoices-only, no `DRAFT`
visibility, cross-brand 404), creator access denial, bank instructions per-currency, proof
submission (happy path, invalid file type, currency mismatch, cross-brand 404, creator denied),
admin review (under-review, verify-full/partial/second-submission-completes, reject-with-reason,
resubmit-after-rejection, duplicate-verification-409, brand/creator-cannot-review-403), direct
payments, and evidence retrieval (owner-only, admin-any, cross-brand-denied, creator-denied,
preserved-after-rejection).

**Real browser QA** (Playwright + the project's cached local Chromium, headless, against the
running dev servers) walked the complete journeys end-to-end and found **no defects**:
- **Admin**: configured USD bank instructions, created a line-itemed draft invoice and a
  flat-amount draft invoice for a freshly-invited test brand, issued both, reviewed a submitted
  receipt, rejected it with a required reason (confirmed the invoice stayed `UNPAID` and the
  rejection didn't touch its paid amount), reviewed and verified a resubmission (confirmed the
  invoice recalculated to `PAID`), recorded a payment directly with no prior submission (confirmed
  `PAID`), and confirmed the finance overview's per-currency Invoiced/Received/Outstanding figures
  matched the real invoices created in the session exactly (never a fake number).
- **Brand**: viewed its own invoices and line items, read the configured bank instructions,
  attempted to upload a non-image file renamed `.png` (confirmed server-side rejection via magic-
  byte sniffing, not just a client-side extension check), successfully submitted a genuine
  receipt, saw it as `Submitted`, saw the `Rejected` status with the admin's exact reason text after
  review, resubmitted a new proof, and saw the invoice reach `Paid` with `$0.00` outstanding after
  admin verification.
- **Security**: a Creator account was blocked by `RouteGuard` from both `/app/admin/billing` and
  `/app/brand/billing`, and separately blocked by the backend itself (`403`) when calling
  `/api/admin/billing/overview` and `/api/brands/billing/overview` directly. A second brand account
  could not open the first brand's invoice via direct URL (`"Invoice not found"`, not a 403 that
  would confirm existence) and could not fetch it via a raw authenticated API call either (`404`).
  A brand's own authenticated session could not call the admin-only verify or void endpoints
  directly (`403`), confirming the UI hiding those buttons isn't the only thing stopping it.

## 12. Configuration requirements

Nothing paid, nothing new to configure beyond what Phase 1-7 already needed. `multer` is the one
new dependency (memory storage only, no S3/cloud SDK). `storage/payment-evidence/` is created
on first upload and is gitignored like `.env` — runtime data, not checked-in fixtures.

## 13. Known limitations / explicitly deferred (per the client's own scope boundaries)

- No payment gateway, automatic bank verification/transfer, or crypto processing — by design, not
  an oversight (§11 of the original spec).
- No automatic commission/platform-fee/campaign-pricing formula exists or was invented — admin
  manually sets every invoice's commercial amount, every time.
- No tax/VAT/legal/international-banking rules are encoded anywhere — bank instruction fields are
  freeform text an admin fills in; nothing about tax treatment is assumed.
- The real receiving bank account details were never available during this phase and were never
  invented — `BankInstructions` starts empty per environment; an operator must configure real
  values before brands can be told where to send money.
- No PDF-generation service — "download/print an invoice" is implemented as the browser's native
  print dialog (`window.print()` on a print-friendly layout, `Printer` button on the brand invoice
  detail page), which already lets a user "Save as PDF." A dedicated server-rendered PDF export was
  not built; this is the documented V1 default, not a gap that blocks anything else.
- Frontend automated test coverage for Phase 8 is two component-level suites
  (`submit-payment-proof-form.test.tsx`, `admin-submissions-panel.test.tsx`,
  `invoice-status-badge.test.tsx` — 16 new tests) covering the riskiest new forms/state
  transitions (file-required validation, reject-requires-reason, verify/reject wiring, status
  badge mapping) — not full-page integration tests for every new screen, consistent with this
  project's existing frontend-test footprint (route-guard/auth-provider/nav-count tests only; see
  CLAUDE.md's "Known limitations").
