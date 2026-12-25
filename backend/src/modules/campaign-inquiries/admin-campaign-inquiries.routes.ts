import { Router } from "express";
import { asyncHandler } from "../../middleware/error-handler.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";
import { listCampaignInquiriesQuerySchema, updateCampaignInquiryStatusSchema } from "./campaign-inquiries.schemas.js";
import {
  getCampaignInquiryForAdmin,
  listCampaignInquiriesForAdmin,
  updateCampaignInquiryStatus,
} from "./campaign-inquiries.service.js";

export const adminCampaignInquiriesRouter = Router();

/// Every route below requires ADMIN — same invariant as every other
/// feature-specific admin router in this codebase (adminReferralsRouter,
/// adminBillingRouter, etc.). There is no code path here that trusts a
/// frontend route guard; this middleware is the real authorization
/// boundary.
adminCampaignInquiriesRouter.use(requireAuth, requireRole("ADMIN"));

adminCampaignInquiriesRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const query = listCampaignInquiriesQuerySchema.parse(req.query);
    const result = await listCampaignInquiriesForAdmin(query);
    res.json(result);
  }),
);

adminCampaignInquiriesRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const inquiry = await getCampaignInquiryForAdmin(req.params.id);
    res.json({ inquiry });
  }),
);

adminCampaignInquiriesRouter.post(
  "/:id/status",
  asyncHandler(async (req, res) => {
    const input = updateCampaignInquiryStatusSchema.parse(req.body);
    const inquiry = await updateCampaignInquiryStatus(req.params.id, input, req.user!.id);
    res.json({ inquiry });
  }),
);
