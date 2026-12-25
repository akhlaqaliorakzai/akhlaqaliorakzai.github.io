import { Router } from "express";
import { asyncHandler } from "../../middleware/error-handler.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";
import {
  bankInstructionsSchema,
  createInvoiceSchema,
  listInvoicesQuerySchema,
  listSubmissionsQuerySchema,
  recordDirectPaymentSchema,
  rejectSubmissionSchema,
  updateInvoiceSchema,
  verifySubmissionSchema,
  voidInvoiceSchema,
} from "./billing.schemas.js";
import {
  createInvoice,
  getInvoiceForAdmin,
  issueInvoice,
  listInvoicesForAdmin,
  updateInvoice,
  voidInvoice,
} from "./invoices.service.js";
import {
  listSubmissionsForAdmin,
  markSubmissionUnderReview,
  recordDirectPayment,
  rejectSubmission,
  verifySubmission,
} from "./payment-submissions.service.js";
import { getFinanceOverview } from "./finance-overview.service.js";
import { listBankInstructions, upsertBankInstructions } from "./bank-instructions.service.js";
import { streamEvidenceForAdmin } from "./evidence.service.js";

export const adminBillingRouter = Router();

adminBillingRouter.use(requireAuth, requireRole("ADMIN"));

// Single-segment literal routes registered before "/:id" — same convention
// as every other router in this codebase (see admin-campaigns.routes.ts's
// own comment on this).
adminBillingRouter.get(
  "/overview",
  asyncHandler(async (_req, res) => {
    res.json({ stats: await getFinanceOverview() });
  }),
);

adminBillingRouter.get(
  "/bank-instructions",
  asyncHandler(async (_req, res) => {
    res.json({ instructions: await listBankInstructions() });
  }),
);
adminBillingRouter.post(
  "/bank-instructions",
  asyncHandler(async (req, res) => {
    const input = bankInstructionsSchema.parse(req.body);
    const instructions = await upsertBankInstructions(input, req.user!.id);
    res.json({ instructions });
  }),
);

adminBillingRouter.get(
  "/submissions",
  asyncHandler(async (req, res) => {
    const query = listSubmissionsQuerySchema.parse(req.query);
    res.json(await listSubmissionsForAdmin(query));
  }),
);
adminBillingRouter.post(
  "/submissions/:id/under-review",
  asyncHandler(async (req, res) => {
    const submission = await markSubmissionUnderReview(req.params.id, req.user!.id);
    res.json({ submission });
  }),
);
adminBillingRouter.post(
  "/submissions/:id/reject",
  asyncHandler(async (req, res) => {
    const input = rejectSubmissionSchema.parse(req.body);
    const submission = await rejectSubmission(req.params.id, input, req.user!.id);
    res.json({ submission });
  }),
);
adminBillingRouter.post(
  "/submissions/:id/verify",
  asyncHandler(async (req, res) => {
    const input = verifySubmissionSchema.parse(req.body);
    const payment = await verifySubmission(req.params.id, input, req.user!.id);
    res.json({ payment });
  }),
);
adminBillingRouter.get(
  "/submissions/:id/evidence",
  asyncHandler(async (req, res) => {
    await streamEvidenceForAdmin(req.params.id, res);
  }),
);

adminBillingRouter.post(
  "/payments/direct",
  asyncHandler(async (req, res) => {
    const input = recordDirectPaymentSchema.parse(req.body);
    const payment = await recordDirectPayment(input, req.user!.id);
    res.status(201).json({ payment });
  }),
);

adminBillingRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const query = listInvoicesQuerySchema.parse(req.query);
    res.json(await listInvoicesForAdmin(query));
  }),
);
adminBillingRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const input = createInvoiceSchema.parse(req.body);
    const invoice = await createInvoice(input, req.user!.id);
    res.status(201).json({ invoice });
  }),
);

adminBillingRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const invoice = await getInvoiceForAdmin(req.params.id);
    res.json({ invoice });
  }),
);
adminBillingRouter.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const input = updateInvoiceSchema.parse(req.body);
    const invoice = await updateInvoice(req.params.id, input, req.user!.id);
    res.json({ invoice });
  }),
);
adminBillingRouter.post(
  "/:id/issue",
  asyncHandler(async (req, res) => {
    const invoice = await issueInvoice(req.params.id, req.user!.id);
    res.json({ invoice });
  }),
);
adminBillingRouter.post(
  "/:id/void",
  asyncHandler(async (req, res) => {
    const input = voidInvoiceSchema.parse(req.body);
    const invoice = await voidInvoice(req.params.id, input.reason, req.user!.id);
    res.json({ invoice });
  }),
);
