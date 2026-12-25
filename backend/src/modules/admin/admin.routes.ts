import { Router } from "express";
import { prisma } from "../../db/prisma.js";
import { asyncHandler, HttpError } from "../../middleware/error-handler.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";
import { createBrandInvitationSchema } from "./invitations.schemas.js";
import { createBrandInvitation, listBrandInvitations, revokeBrandInvitation } from "./invitations.service.js";
import { listCreatorsQuerySchema } from "./creators-directory.schemas.js";
import { getCreatorDetailForAdmin, listCreatorsForAdmin } from "./creators-directory.service.js";
import { listBrandsQuerySchema } from "./brands-directory.schemas.js";
import { searchBrandsForAdmin } from "./brands-directory.service.js";
import { setActiveStatusSchema } from "./account-status.schemas.js";
import { setBrandActiveStatus, setCreatorActiveStatus } from "./account-status.service.js";
import { listAuditLogQuerySchema } from "./audit-log.schemas.js";
import { listAuditLogForAdmin } from "./audit-log.service.js";

export const adminRouter = Router();

// Every route here requires ADMIN. This is also the ONLY place in the API
// where a record can be looked up by an arbitrary :id — by design, neither
// the CREATOR nor BRAND routers expose any id-parameterized route at all,
// so there is no path for a creator/brand to reach another creator's or
// brand's record even by guessing an id; they'd have to reach this router
// first, which the role check above already blocks.
adminRouter.use(requireAuth, requireRole("ADMIN"));

// Unpaginated, filter-less — unchanged since Phase 1. Kept exactly as-is
// because existing creator-picker dropdowns (assign-participant,
// create-payment) already depend on this exact flat shape. The new
// searchable/filterable/paginated directory lives at a separate path
// below, specifically so this one never has to change shape underneath
// those pickers.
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

// Registered before "/creators/:id" for the same reason as every other
// "/dashboard"-before-":id" case in this codebase (see
// campaigns/admin-campaigns.routes.ts's comment) — otherwise ":id" would
// try (and fail) to treat "search" as a creator id.
adminRouter.get(
  "/creators/search",
  asyncHandler(async (req, res) => {
    const query = listCreatorsQuerySchema.parse(req.query);
    const result = await listCreatorsForAdmin(query);
    res.json(result);
  }),
);

adminRouter.get(
  "/creators/:id",
  asyncHandler(async (req, res) => {
    const result = await getCreatorDetailForAdmin(req.params.id);
    res.json(result);
  }),
);

adminRouter.post(
  "/creators/:id/status",
  asyncHandler(async (req, res) => {
    const input = setActiveStatusSchema.parse(req.body);
    const user = await setCreatorActiveStatus(req.params.id, input.isActive, req.user!.id);
    res.json({ user });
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

// Registered before "/brands/:id" for the same reason as "/creators/search"
// above — otherwise ":id" would try (and fail) to treat "search" as a
// brand id. Additive: the plain, unpaginated "/brands" route above is
// kept exactly as-is because the invoice-creation and campaign-creation
// brand pickers depend on its exact flat shape.
adminRouter.get(
  "/brands/search",
  asyncHandler(async (req, res) => {
    const query = listBrandsQuerySchema.parse(req.query);
    const result = await searchBrandsForAdmin(query);
    res.json(result);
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
  "/brands/:id/status",
  asyncHandler(async (req, res) => {
    const input = setActiveStatusSchema.parse(req.body);
    const user = await setBrandActiveStatus(req.params.id, input.isActive, req.user!.id);
    res.json({ user });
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
  "/audit-log",
  asyncHandler(async (req, res) => {
    const query = listAuditLogQuerySchema.parse(req.query);
    const result = await listAuditLogForAdmin(query);
    res.json(result);
  }),
);

adminRouter.get(
  "/brand-invitations",
  asyncHandler(async (_req, res) => {
    const invitations = await listBrandInvitations();
    res.json({ invitations });
  }),
);

adminRouter.post(
  "/brand-invitations/:id/revoke",
  asyncHandler(async (req, res) => {
    const invitation = await revokeBrandInvitation(req.params.id, req.user!.id);
    res.json({ invitation });
  }),
);
