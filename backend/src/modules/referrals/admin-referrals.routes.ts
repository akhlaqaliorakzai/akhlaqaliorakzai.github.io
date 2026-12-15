import { Router } from "express";
import { asyncHandler } from "../../middleware/error-handler.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";
import { listReferralsQuerySchema, revokeReferralSchema } from "./referrals.schemas.js";
import { listReferralsForAdmin, revokeReferral } from "./referrals.service.js";

export const adminReferralsRouter = Router();

adminReferralsRouter.use(requireAuth, requireRole("ADMIN"));

adminReferralsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const query = listReferralsQuerySchema.parse(req.query);
    const result = await listReferralsForAdmin(query);
    res.json(result);
  }),
);

adminReferralsRouter.post(
  "/:id/revoke",
  asyncHandler(async (req, res) => {
    const input = revokeReferralSchema.parse(req.body);
    const referral = await revokeReferral(req.params.id, input.reason, req.user!.id);
    res.json({ referral });
  }),
);
