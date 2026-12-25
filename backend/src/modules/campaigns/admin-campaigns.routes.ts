import { Router } from "express";
import { asyncHandler } from "../../middleware/error-handler.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";
import {
  adminReviewCampaignSchema,
  adminReviewSubmissionSchema,
  assignParticipantSchema,
  changeCampaignStatusSchema,
  createCampaignSchema,
  createDeliverableSchema,
  decideApplicationSchema,
  listApplicationsQuerySchema,
  listCampaignsQuerySchema,
  listSubmissionsQuerySchema,
  removeParticipantSchema,
  updateCampaignSchema,
  updateDeliverableSchema,
} from "./campaigns.schemas.js";
import {
  changeCampaignStatus,
  createCampaign,
  getCampaignDetailOrThrow,
  listCampaignsForAdmin,
  updateCampaign,
} from "./campaigns.service.js";
import { adminReviewCampaign, listCampaignReviewHistory } from "./brand-campaign-review.service.js";
import { ADMIN_CAMPAIGN_DECISION_ACTIONS } from "./campaign-review-lifecycle.js";
import { decideApplication, listApplicationsForAdmin } from "./applications.service.js";
import { assignParticipant, listParticipantsForCampaign, removeParticipant } from "./participants.service.js";
import { createDeliverable, listDeliverablesForCampaign, updateDeliverable } from "./deliverables.service.js";
import { adminReviewSubmission, listSubmissionsForAdmin } from "./submissions.service.js";
import { ADMIN_DECISION_ACTIONS } from "./submission-lifecycle.js";
import { getAdminDashboard } from "./dashboards.service.js";

export const adminCampaignsRouter = Router();

adminCampaignsRouter.use(requireAuth, requireRole("ADMIN"));

// Registered before "/:id" deliberately — both are single-segment GET
// routes, so this literal path must be matched first or it would otherwise
// be swallowed by "/:id" (which would try, and fail, to find a campaign
// with id "dashboard").
adminCampaignsRouter.get(
  "/dashboard",
  asyncHandler(async (_req, res) => {
    const stats = await getAdminDashboard();
    res.json({ stats });
  }),
);

// --- Campaigns -------------------------------------------------------------

adminCampaignsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const query = listCampaignsQuerySchema.parse(req.query);
    const result = await listCampaignsForAdmin(query);
    res.json(result);
  }),
);

adminCampaignsRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const input = createCampaignSchema.parse(req.body);
    const campaign = await createCampaign(input, req.user!.id);
    res.status(201).json({ campaign });
  }),
);

adminCampaignsRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const campaign = await getCampaignDetailOrThrow(req.params.id);
    const reviews = await listCampaignReviewHistory(campaign.id);
    res.json({ campaign, reviews });
  }),
);

adminCampaignsRouter.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const input = updateCampaignSchema.parse(req.body);
    const campaign = await updateCampaign(req.params.id, input, req.user!.id);
    res.json({ campaign });
  }),
);

adminCampaignsRouter.post(
  "/:id/status",
  asyncHandler(async (req, res) => {
    const input = changeCampaignStatusSchema.parse(req.body);
    const campaign = await changeCampaignStatus(req.params.id, input.status, req.user!.id);
    res.json({ campaign });
  }),
);

/**
 * Admin's decision on a Brand-submitted campaign (Phase 3). Deliberately a
 * separate endpoint from `/:id/status` above: approving/rejecting/
 * requesting-changes on the *review* never touches `CampaignStatus` — Admin
 * still has to separately call `/:id/status` to actually activate a campaign,
 * exactly as before. This is what keeps "Admin finalizes and activates" a
 * real, distinct step instead of something a review decision does for free.
 */
adminCampaignsRouter.post(
  "/:id/review",
  asyncHandler(async (req, res) => {
    const input = adminReviewCampaignSchema.parse(req.body);
    if (!ADMIN_CAMPAIGN_DECISION_ACTIONS.includes(input.action)) {
      res.status(400).json({ error: "Invalid review action." });
      return;
    }
    const campaign = await adminReviewCampaign(req.params.id, input.action, input.comments, req.user!.id);
    res.json({ campaign });
  }),
);

// --- Deliverables ------------------------------------------------------------

adminCampaignsRouter.get(
  "/:id/deliverables",
  asyncHandler(async (req, res) => {
    const deliverables = await listDeliverablesForCampaign(req.params.id);
    res.json({ deliverables });
  }),
);

adminCampaignsRouter.post(
  "/:id/deliverables",
  asyncHandler(async (req, res) => {
    const input = createDeliverableSchema.parse(req.body);
    const deliverable = await createDeliverable(req.params.id, input, req.user!.id);
    res.status(201).json({ deliverable });
  }),
);

adminCampaignsRouter.patch(
  "/deliverables/:deliverableId",
  asyncHandler(async (req, res) => {
    const input = updateDeliverableSchema.parse(req.body);
    const deliverable = await updateDeliverable(req.params.deliverableId, input, req.user!.id);
    res.json({ deliverable });
  }),
);

// --- Applications ------------------------------------------------------------

adminCampaignsRouter.get(
  "/applications/list",
  asyncHandler(async (req, res) => {
    const query = listApplicationsQuerySchema.parse(req.query);
    const result = await listApplicationsForAdmin(query);
    res.json(result);
  }),
);

adminCampaignsRouter.post(
  "/applications/:applicationId/decision",
  asyncHandler(async (req, res) => {
    const input = decideApplicationSchema.parse(req.body);
    const application = await decideApplication(
      req.params.applicationId,
      input.decision,
      input.reviewNote,
      req.user!.id,
    );
    res.json({ application });
  }),
);

// --- Participants --------------------------------------------------------

adminCampaignsRouter.get(
  "/:id/participants",
  asyncHandler(async (req, res) => {
    const participants = await listParticipantsForCampaign(req.params.id);
    res.json({ participants });
  }),
);

adminCampaignsRouter.post(
  "/:id/participants",
  asyncHandler(async (req, res) => {
    const input = assignParticipantSchema.parse(req.body);
    const participant = await assignParticipant(req.params.id, input.creatorProfileId, req.user!.id);
    res.status(201).json({ participant });
  }),
);

adminCampaignsRouter.post(
  "/participants/:participantId/remove",
  asyncHandler(async (req, res) => {
    const input = removeParticipantSchema.parse(req.body);
    const participant = await removeParticipant(req.params.participantId, input.reason, req.user!.id);
    res.json({ participant });
  }),
);

// --- Submissions -----------------------------------------------------------

adminCampaignsRouter.get(
  "/submissions/list",
  asyncHandler(async (req, res) => {
    const query = listSubmissionsQuerySchema.parse(req.query);
    const result = await listSubmissionsForAdmin(query);
    res.json(result);
  }),
);

adminCampaignsRouter.post(
  "/submissions/:submissionId/review",
  asyncHandler(async (req, res) => {
    const input = adminReviewSubmissionSchema.parse(req.body);
    if (!ADMIN_DECISION_ACTIONS.includes(input.action)) {
      res.status(400).json({ error: "Invalid review action." });
      return;
    }
    const submission = await adminReviewSubmission(
      req.params.submissionId,
      input.action,
      input.comments,
      req.user!.id,
    );
    res.json({ submission });
  }),
);
