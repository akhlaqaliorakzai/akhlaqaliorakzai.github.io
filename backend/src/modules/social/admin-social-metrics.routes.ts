import { Router } from "express";
import { asyncHandler } from "../../middleware/error-handler.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";
import { listSocialMetricsQuerySchema, reviewSocialMetricsSchema } from "./social.schemas.js";
import { listSocialMetricSubmissionsForAdmin, reviewSocialMetricSubmission } from "./social.service.js";

export const adminSocialMetricsRouter = Router();

adminSocialMetricsRouter.use(requireAuth, requireRole("ADMIN"));

adminSocialMetricsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const query = listSocialMetricsQuerySchema.parse(req.query);
    const result = await listSocialMetricSubmissionsForAdmin(query);
    res.json(result);
  }),
);

adminSocialMetricsRouter.post(
  "/:submissionId/review",
  asyncHandler(async (req, res) => {
    const input = reviewSocialMetricsSchema.parse(req.body);
    const submission = await reviewSocialMetricSubmission(
      req.params.submissionId,
      input.decision,
      input.reviewNote,
      req.user!.id,
    );
    res.json({ submission });
  }),
);
