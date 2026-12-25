import { Router } from "express";
import { asyncHandler } from "../../middleware/error-handler.js";
import { campaignInquiryRateLimit } from "../../middleware/rate-limit.js";
import { createCampaignInquirySchema } from "./campaign-inquiries.schemas.js";
import { createCampaignInquiry } from "./campaign-inquiries.service.js";

/// Public and unauthenticated by design — this is the one router in the
/// whole backend, alongside authRouter's /register and /login, that a
/// visitor can reach without a session. Global CSRF protection
/// (csrf.ts's `requireCsrf`, mounted in app.ts) already covers this
/// unconditionally, since it's stateless and doesn't require a session.
export const campaignInquiriesRouter = Router();

campaignInquiriesRouter.post(
  "/",
  campaignInquiryRateLimit,
  asyncHandler(async (req, res) => {
    const input = createCampaignInquirySchema.parse(req.body);
    const inquiry = await createCampaignInquiry(input, req);

    // Deliberately minimal — never echoes back the submitted contact/
    // company/objective/details content, and never exposes status/
    // adminNotes/reviewer fields to the public caller.
    res.status(201).json({
      inquiry: {
        id: inquiry.id,
        createdAt: inquiry.createdAt,
      },
    });
  }),
);
