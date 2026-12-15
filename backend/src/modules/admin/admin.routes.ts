import { Router } from "express";
import { prisma } from "../../db/prisma.js";
import { asyncHandler, HttpError } from "../../middleware/error-handler.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";
import { createBrandInvitationSchema } from "./invitations.schemas.js";
import { createBrandInvitation, listBrandInvitations } from "./invitations.service.js";

export const adminRouter = Router();

// Every route here requires ADMIN. This is also the ONLY place in the API
// where a record can be looked up by an arbitrary :id — by design, neither
// the CREATOR nor BRAND routers expose any id-parameterized route at all,
// so there is no path for a creator/brand to reach another creator's or
// brand's record even by guessing an id; they'd have to reach this router
// first, which the role check above already blocks.
adminRouter.use(requireAuth, requireRole("ADMIN"));

adminRouter.get(
  "/creators",
  asyncHandler(async (_req, res) => {
    const creators = await prisma.creatorProfile.findMany({
      include: { socialAccounts: true, user: { select: { email: true, isActive: true, createdAt: true } } },
      orderBy: { createdAt: "desc" },
    });
    res.json({ creators });
  }),
);

adminRouter.get(
  "/creators/:id",
  asyncHandler(async (req, res) => {
    const creator = await prisma.creatorProfile.findUnique({
      where: { id: req.params.id },
      include: { socialAccounts: true, user: { select: { email: true, isActive: true, createdAt: true } } },
    });
    if (!creator) throw new HttpError(404, "Creator not found.");
    res.json({ creator });
  }),
);

adminRouter.get(
  "/brands",
  asyncHandler(async (_req, res) => {
    const brands = await prisma.brandProfile.findMany({
      include: {
        user: { select: { email: true, isActive: true, createdAt: true } },
        referredByCreator: { select: { id: true, displayName: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    res.json({ brands });
  }),
);

adminRouter.get(
  "/brands/:id",
  asyncHandler(async (req, res) => {
    const brand = await prisma.brandProfile.findUnique({
      where: { id: req.params.id },
      include: {
        user: { select: { email: true, isActive: true, createdAt: true } },
        referredByCreator: { select: { id: true, displayName: true } },
      },
    });
    if (!brand) throw new HttpError(404, "Brand not found.");
    res.json({ brand });
  }),
);

adminRouter.post(
  "/brand-invitations",
  asyncHandler(async (req, res) => {
    const input = createBrandInvitationSchema.parse(req.body);
    const { invitation, rawToken } = await createBrandInvitation(req.user!.id, input);

    res.status(201).json({
      invitation: {
        id: invitation.id,
        email: invitation.email,
        companyName: invitation.companyName,
        expiresAt: invitation.expiresAt,
      },
      // Returned exactly once — the admin must copy this link now. Build
      // the real acceptance URL on the frontend from this raw token; it is
      // never persisted or logged anywhere on the backend.
      rawToken,
    });
  }),
);

adminRouter.get(
  "/brand-invitations",
  asyncHandler(async (_req, res) => {
    const invitations = await listBrandInvitations();
    res.json({ invitations });
  }),
);
