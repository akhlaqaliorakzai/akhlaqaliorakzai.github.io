import { Router } from "express";
import { asyncHandler, HttpError } from "../../middleware/error-handler.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";
import { getOwnCreatorProfileIdOrThrow } from "../../utils/session-profile.js";
import {
  createApplicationSchema,
  createSubmissionSchema,
  listCampaignsQuerySchema,
} from "./campaigns.schemas.js";
import { getCampaignDetailOrThrow, listCampaignsForCreator } from "./campaigns.service.js";
import { applyToCampaign, listApplicationsForCreator, withdrawApplication } from "./applications.service.js";
import { listParticipationsForCreator } from "./participants.service.js";
import {
  getSubmissionForCreatorOrThrow,
  listSubmissionsForCreator,
  submitOrResubmit,
} from "./submissions.service.js";
import { prisma } from "../../db/prisma.js";
import { getCreatorDashboard } from "./dashboards.service.js";

export const creatorCampaignsRouter = Router();

creatorCampaignsRouter.use(requireAuth, requireRole("CREATOR"));

// Registered before "/:id" for the same reason as the admin router — see
// that file's comment.
creatorCampaignsRouter.get(
  "/dashboard",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnCreatorProfileIdOrThrow(req.user!.id);
    const stats = await getCreatorDashboard(creatorProfileId);
    res.json({ stats });
  }),
);

// --- Discovery ---------------------------------------------------------------

creatorCampaignsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnCreatorProfileIdOrThrow(req.user!.id);
    const query = listCampaignsQuerySchema.parse(req.query);
    const result = await listCampaignsForCreator(query, creatorProfileId);
    res.json(result);
  }),
);

creatorCampaignsRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const campaign = await getCampaignDetailOrThrow(req.params.id);

    if (campaign.status !== "ACTIVE") {
      // Discovery excludes DRAFT/ARCHIVED/PAUSED/COMPLETED campaigns
      // (requirement §5) for creators with no relationship to it yet — but
      // a creator who already applied to or participated in this campaign
      // must still be able to view it (e.g. an accepted campaign that was
      // later paused or completed), so check for an existing relationship
      // before falling back to "not found". Same response either way a
      // nonexistent id would give, so this never confirms a hidden
      // campaign's existence to an uninvolved creator.
      const creatorProfileId = await getOwnCreatorProfileIdOrThrow(req.user!.id);
      const [hasApplication, hasParticipation] = await Promise.all([
        prisma.campaignApplication.findUnique({
          where: { campaignId_creatorProfileId: { campaignId: campaign.id, creatorProfileId } },
          select: { id: true },
        }),
        prisma.campaignParticipant.findUnique({
          where: { campaignId_creatorProfileId: { campaignId: campaign.id, creatorProfileId } },
          select: { id: true },
        }),
      ]);
      if (!hasApplication && !hasParticipation) {
        throw new HttpError(404, "Campaign not found.");
      }
    }

    res.json({ campaign });
  }),
);

// --- Applications --------------------------------------------------------

creatorCampaignsRouter.post(
  "/:id/apply",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnCreatorProfileIdOrThrow(req.user!.id);
    const input = createApplicationSchema.parse(req.body);
    const application = await applyToCampaign(req.params.id, creatorProfileId, req.user!.id, input.message);
    res.status(201).json({ application });
  }),
);

creatorCampaignsRouter.get(
  "/applications/mine",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnCreatorProfileIdOrThrow(req.user!.id);
    const applications = await listApplicationsForCreator(creatorProfileId);
    res.json({ applications });
  }),
);

creatorCampaignsRouter.post(
  "/applications/:applicationId/withdraw",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnCreatorProfileIdOrThrow(req.user!.id);
    await withdrawApplication(req.params.applicationId, creatorProfileId, req.user!.id);
    res.json({ ok: true });
  }),
);

// --- My campaigns / deliverables ------------------------------------------

creatorCampaignsRouter.get(
  "/participations/mine",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnCreatorProfileIdOrThrow(req.user!.id);
    const participations = await listParticipationsForCreator(creatorProfileId);
    res.json({ participations });
  }),
);

creatorCampaignsRouter.get(
  "/:id/deliverables",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnCreatorProfileIdOrThrow(req.user!.id);
    const participant = await prisma.campaignParticipant.findFirst({
      where: { campaignId: req.params.id, creatorProfileId, status: "ACTIVE" },
    });
    if (!participant) throw new HttpError(403, "You are not an active participant of this campaign.");

    const deliverables = await prisma.campaignDeliverable.findMany({
      where: { campaignId: req.params.id },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    res.json({ deliverables });
  }),
);

// --- Submissions -----------------------------------------------------------

creatorCampaignsRouter.post(
  "/:id/submissions",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnCreatorProfileIdOrThrow(req.user!.id);
    const input = createSubmissionSchema.parse(req.body);
    const submission = await submitOrResubmit(req.params.id, creatorProfileId, req.user!.id, input);
    res.status(201).json({ submission });
  }),
);

creatorCampaignsRouter.get(
  "/submissions/mine",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnCreatorProfileIdOrThrow(req.user!.id);
    const submissions = await listSubmissionsForCreator(creatorProfileId);
    res.json({ submissions });
  }),
);

creatorCampaignsRouter.get(
  "/submissions/:submissionId",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnCreatorProfileIdOrThrow(req.user!.id);
    const submission = await getSubmissionForCreatorOrThrow(req.params.submissionId, creatorProfileId);
    res.json({ submission });
  }),
);
