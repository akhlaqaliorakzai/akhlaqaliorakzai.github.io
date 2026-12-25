import { Router } from "express";
import multer from "multer";
import { asyncHandler, HttpError } from "../../middleware/error-handler.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";
import { getOwnBrandProfileIdOrThrow } from "../../utils/session-profile.js";
import { listInvoicesQuerySchema, submitPaymentProofSchema } from "./billing.schemas.js";
import { getBrandBillingOverview, getInvoiceForBrandOrThrow, listInvoicesForBrand } from "./invoices.service.js";
import { listSubmissionsForInvoice, submitPaymentProof } from "./payment-submissions.service.js";
import { getBankInstructionsForCurrency } from "./bank-instructions.service.js";
import { streamEvidenceForBrand } from "./evidence.service.js";
import { MAX_EVIDENCE_FILE_BYTES } from "../../utils/file-storage.js";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_EVIDENCE_FILE_BYTES, files: 1 } });

export const brandBillingRouter = Router();

brandBillingRouter.use(requireAuth, requireRole("BRAND"));

brandBillingRouter.get(
  "/overview",
  asyncHandler(async (req, res) => {
    const brandId = await getOwnBrandProfileIdOrThrow(req.user!.id);
    res.json({ stats: await getBrandBillingOverview(brandId) });
  }),
);

/** Read-only for the brand — bank instructions are Admin-managed, not brand-specific; this just resolves which (if any) account applies to the given currency. */
brandBillingRouter.get(
  "/bank-instructions/:currency",
  asyncHandler(async (req, res) => {
    await getOwnBrandProfileIdOrThrow(req.user!.id);
    const instructions = await getBankInstructionsForCurrency(req.params.currency.toUpperCase());
    res.json({ instructions });
  }),
);

brandBillingRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const brandId = await getOwnBrandProfileIdOrThrow(req.user!.id);
    const query = listInvoicesQuerySchema.parse(req.query);
    res.json(await listInvoicesForBrand(brandId, query));
  }),
);

brandBillingRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const brandId = await getOwnBrandProfileIdOrThrow(req.user!.id);
    const invoice = await getInvoiceForBrandOrThrow(req.params.id, brandId);
    const submissions = await listSubmissionsForInvoice(invoice.id);
    res.json({ invoice, submissions });
  }),
);

brandBillingRouter.post(
  "/:id/submissions",
  upload.single("evidence"),
  asyncHandler(async (req, res) => {
    const brandId = await getOwnBrandProfileIdOrThrow(req.user!.id);
    if (!req.file) throw new HttpError(400, "Attach a receipt or screenshot (JPG, PNG, or PDF).");
    const input = submitPaymentProofSchema.parse({ ...req.body, invoiceId: req.params.id });
    const submission = await submitPaymentProof(
      input,
      { buffer: req.file.buffer, originalName: req.file.originalname },
      brandId,
      req.user!.id,
    );
    res.status(201).json({ submission });
  }),
);

brandBillingRouter.get(
  "/:id/submissions/:submissionId/evidence",
  asyncHandler(async (req, res) => {
    const brandId = await getOwnBrandProfileIdOrThrow(req.user!.id);
    await streamEvidenceForBrand(req.params.id, req.params.submissionId, brandId, res);
  }),
);
