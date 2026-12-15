import { Router } from "express";
import { asyncHandler, HttpError } from "../../middleware/error-handler.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";
import { getOwnBrandProfileIdOrThrow } from "../../utils/session-profile.js";
import {
  brandReviewSubmissionSchema,
  listCampaignsQuerySchema,
  listSubmissionsQuerySchema,
} from "./campaigns.schemas.js";
import { getCampaignDetailOrThrow, listCampaignsForBrand } from "./campaigns.service.js";
import { listParticipantsForCampaign } from "./participants.service.js";
import { brandReviewSubmission, listSubmissionsForBrand } from "./submissions.service.js";
import { BRAND_DECISION_ACTIONS } from "./submission-lifecycle.js";
import { getBrandDashboard } from "./dashboards.service.js";

export const brandCampaignsRouter = Router();

brandCampaignsRouter.use(requireAuth, requireRole("BRAND"));

// Registered before "/:id" for the same reason as the admin router — see
// that file's comment.
brandCampaignsRouter.get(
  "/dashboard",
  asyncHandler(async (req, res) => {
    const brandId = await getOwnBrandProfileIdOrThrow(req.user!.id);
    const stats = await getBrandDashboard(brandId);
    res.json({ stats });
  }),
);

/**
 * Every handler below resolves `brandId` from the authenticated session
 * (never from a URL param or request body) and uses it as the scoping
 * filter for every query — this, not anything in the frontend, is what
 * makes it impossible for Brand A to read or act on Brand B's campaigns,
 * participants, or submissions. See docs/SECURITY_AND_PRIVACY.md.
 */
async function assertOwnCampaign(campaignId: string, brandId: string) {
  const campaign = await getCampaignDetailOrThrow(campaignId);
  if (campaign.brandId !== brandId) {
    // Same response as "doesn't exist" — a brand probing another brand's
    // campaign id should not be able to distinguish "not mine" from
    // "doesn't exist" by response shape.
    throw new HttpError(404, "Campaign not found.");
  }
  return campaign;
}

brandCampaignsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const brandId = await getOwnBrandProfileIdOrThrow(req.user!.id);
    const query = listCampaignsQuerySchema.parse(req.query);
    const result = await listCampaignsForBrand(brandId, query);
    res.json(result);
  }),
);

brandCampaignsRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const brandId = await getOwnBrandProfileIdOrThrow(req.user!.id);
    const campaign = await assertOwnCampaign(req.params.id, brandId);
    res.json({ campaign });
  }),
);

brandCampaignsRouter.get(
  "/:id/participants",
  asyncHandler(async (req, res) => {
    const brandId = await getOwnBrandProfileIdOrThrow(req.user!.id);
    await assertOwnCampaign(req.params.id, brandId);
    const participants = await listParticipantsForCampaign(req.params.id);
    // `listParticipantsForCampaign` is shared with the admin router, whose
    // response is allowed to include `countryRegion` — a creator's
    // country/region is creator-private + admin-only by default (see
    // docs/SECURITY_AND_PRIVACY.md §4), so it must be stripped here before
    // this brand-facing response goes out.
    const brandSafeParticipants = participants.map((p) => ({
      ...p,
      creatorProfile: p.creatorProfile
        ? { id: p.creatorProfile.id, displayName: p.creatorProfile.displayName }
        : p.creatorProfile,
    }));
    res.json({ participants: brandSafeParticipants });
  }),
);

brandCampaignsRouter.get(
  "/submissions/list",
  asyncHandler(async (req, res) => {
    const brandId = await getOwnBrandProfileIdOrThrow(req.user!.id);
    const query = listSubmissionsQuerySchema.parse(req.query);
    const result = await listSubmissionsForBrand(brandId, query);
    res.json(result);
  }),
);

brandCampaignsRouter.post(
  "/submissions/:submissionId/review",
  asyncHandler(async (req, res) => {
    const brandId = await getOwnBrandProfileIdOrThrow(req.user!.id);
    const input = brandReviewSubmissionSchema.parse(req.body);
    if (!BRAND_DECISION_ACTIONS.includes(input.action)) {
      res.status(400).json({ error: "Invalid review action." });
      return;
    }
    const submission = await brandReviewSubmission(
      req.params.submissionId,
      input.action,
      input.comments,
      req.user!.id,
      brandId,
    );
    res.json({ submission });
  }),
);
