import { Router } from "express";
import { asyncHandler, HttpError } from "../../middleware/error-handler.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";
import { prisma } from "../../db/prisma.js";
import { getOwnBrandProfileIdOrThrow } from "../../utils/session-profile.js";
import {
  brandReviewSubmissionSchema,
  createBrandCampaignSchema,
  createDeliverableSchema,
  listCampaignsQuerySchema,
  listSubmissionsQuerySchema,
  updateBrandCampaignSchema,
  updateDeliverableSchema,
} from "./campaigns.schemas.js";
import { getCampaignDetailOrThrow, listCampaignsForBrand } from "./campaigns.service.js";
import {
  createDraftCampaign,
  listCampaignReviewHistory,
  submitCampaignForReview,
  updateDraftCampaign,
  withdrawCampaignReview,
} from "./brand-campaign-review.service.js";
import { canBrandEditCampaign } from "./campaign-review-lifecycle.js";
import { createDeliverable, listDeliverablesForCampaign, updateDeliverable } from "./deliverables.service.js";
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

/**
 * Creates a brand-owned campaign draft (Phase 3 — see
 * docs/PHASE3_BRAND_CAMPAIGN_REVIEW.md). `brandId` is always this session's
 * own BrandProfile id — there is no way to pass one in — so a brand can
 * never create a campaign "belonging to" another brand. The new campaign
 * always starts `status: DRAFT` / `reviewStatus: DRAFT`: a brand can never
 * create anything other than a draft, and can never set `requiresBrandApproval`.
 */
brandCampaignsRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const brandId = await getOwnBrandProfileIdOrThrow(req.user!.id);
    const input = createBrandCampaignSchema.parse(req.body);
    const campaign = await createDraftCampaign(input, brandId, req.user!.id);
    res.status(201).json({ campaign });
  }),
);

brandCampaignsRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const brandId = await getOwnBrandProfileIdOrThrow(req.user!.id);
    const campaign = await assertOwnCampaign(req.params.id, brandId);
    // Review history is only ever attached here and on the admin detail
    // route — never on the creator-facing one. See
    // listCampaignReviewHistory's own comment for why that boundary matters.
    const reviews = await listCampaignReviewHistory(campaign.id);
    res.json({ campaign, reviews });
  }),
);

brandCampaignsRouter.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const brandId = await getOwnBrandProfileIdOrThrow(req.user!.id);
    const input = updateBrandCampaignSchema.parse(req.body);
    const campaign = await updateDraftCampaign(req.params.id, input, brandId, req.user!.id);
    res.json({ campaign });
  }),
);

brandCampaignsRouter.post(
  "/:id/submit",
  asyncHandler(async (req, res) => {
    const brandId = await getOwnBrandProfileIdOrThrow(req.user!.id);
    const campaign = await submitCampaignForReview(req.params.id, brandId, req.user!.id);
    res.json({ campaign });
  }),
);

brandCampaignsRouter.post(
  "/:id/withdraw",
  asyncHandler(async (req, res) => {
    const brandId = await getOwnBrandProfileIdOrThrow(req.user!.id);
    const campaign = await withdrawCampaignReview(req.params.id, brandId, req.user!.id);
    res.json({ campaign });
  }),
);

brandCampaignsRouter.get(
  "/:id/deliverables",
  asyncHandler(async (req, res) => {
    const brandId = await getOwnBrandProfileIdOrThrow(req.user!.id);
    await assertOwnCampaign(req.params.id, brandId);
    const deliverables = await listDeliverablesForCampaign(req.params.id);
    res.json({ deliverables });
  }),
);

brandCampaignsRouter.post(
  "/:id/deliverables",
  asyncHandler(async (req, res) => {
    const brandId = await getOwnBrandProfileIdOrThrow(req.user!.id);
    const campaign = await assertOwnCampaign(req.params.id, brandId);
    if (!canBrandEditCampaign(campaign.reviewStatus)) {
      throw new HttpError(409, "This campaign's deliverables cannot be edited in its current review state.");
    }
    const input = createDeliverableSchema.parse(req.body);
    const deliverable = await createDeliverable(req.params.id, input, req.user!.id);
    res.status(201).json({ deliverable });
  }),
);

brandCampaignsRouter.patch(
  "/deliverables/:deliverableId",
  asyncHandler(async (req, res) => {
    const brandId = await getOwnBrandProfileIdOrThrow(req.user!.id);
    const deliverable = await prisma.campaignDeliverable.findUnique({
      where: { id: req.params.deliverableId },
      select: { campaignId: true },
    });
    if (!deliverable) throw new HttpError(404, "Deliverable not found.");
    const campaign = await assertOwnCampaign(deliverable.campaignId, brandId);
    if (!canBrandEditCampaign(campaign.reviewStatus)) {
      throw new HttpError(409, "This campaign's deliverables cannot be edited in its current review state.");
    }
    const input = updateDeliverableSchema.parse(req.body);
    const updated = await updateDeliverable(req.params.deliverableId, input, req.user!.id);
    res.json({ deliverable: updated });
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
