import { Router } from "express";
import { prisma } from "../../db/prisma.js";
import { asyncHandler, HttpError } from "../../middleware/error-handler.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";
import { updateCreatorProfileSchema } from "./creators.schemas.js";

export const creatorsRouter = Router();

// Every route below is scoped to req.user.id (from the server-side
// session) — there is no :id param anywhere a creator could substitute
// another creator's identifier. See docs/SECURITY_AND_PRIVACY.md.
creatorsRouter.use(requireAuth, requireRole("CREATOR"));

creatorsRouter.get(
  "/me",
  asyncHandler(async (req, res) => {
    const profile = await prisma.creatorProfile.findUnique({
      where: { userId: req.user!.id },
      include: { socialAccounts: true },
    });

    if (!profile) throw new HttpError(404, "Creator profile not found.");

    res.json({ profile });
  }),
);

creatorsRouter.patch(
  "/me",
  asyncHandler(async (req, res) => {
    const input = updateCreatorProfileSchema.parse(req.body);

    const profile = await prisma.creatorProfile.update({
      where: { userId: req.user!.id },
      data: input,
      include: { socialAccounts: true },
    });

    res.json({ profile });
  }),
);
