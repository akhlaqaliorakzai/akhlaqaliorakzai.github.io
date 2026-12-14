import { Router } from "express";
import { prisma } from "../../db/prisma.js";
import { asyncHandler, HttpError } from "../../middleware/error-handler.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";
import { updateBrandProfileSchema } from "./brands.schemas.js";

export const brandsRouter = Router();

// Scoped to req.user.id only — there is deliberately no "/brands/:id" route
// reachable by the BRAND role, so there is no parameter a brand could ever
// substitute to reach another brand's record. Cross-brand access exists
// only on the ADMIN router, which BRAND sessions cannot reach at all.
brandsRouter.use(requireAuth, requireRole("BRAND"));

brandsRouter.get(
  "/me",
  asyncHandler(async (req, res) => {
    const profile = await prisma.brandProfile.findUnique({ where: { userId: req.user!.id } });
    if (!profile) throw new HttpError(404, "Brand profile not found.");
    res.json({ profile });
  }),
);

brandsRouter.patch(
  "/me",
  asyncHandler(async (req, res) => {
    const input = updateBrandProfileSchema.parse(req.body);

    const profile = await prisma.brandProfile.update({
      where: { userId: req.user!.id },
      data: input,
    });

    res.json({ profile });
  }),
);
