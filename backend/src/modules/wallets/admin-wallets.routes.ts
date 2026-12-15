import { Router } from "express";
import { asyncHandler } from "../../middleware/error-handler.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";
import { listWalletsQuerySchema } from "./wallets.schemas.js";
import { listWalletsForAdmin } from "./wallets.service.js";

export const adminWalletsRouter = Router();

adminWalletsRouter.use(requireAuth, requireRole("ADMIN"));

// Read-only by design — needed so an admin can see where to send a payout
// (docs/PRODUCT_REQUIREMENTS.md §G), but an admin should never be able to
// redirect a creator's own payout destination; only the creator who owns a
// wallet can add, edit, or remove it (see creators.routes.ts).
adminWalletsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const query = listWalletsQuerySchema.parse(req.query);
    const result = await listWalletsForAdmin(query);
    res.json(result);
  }),
);
