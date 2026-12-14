import { Router, type Request } from "express";
import { asyncHandler } from "../../middleware/error-handler.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { authRateLimit } from "../../middleware/rate-limit.js";
import { writeAuditLog } from "../../utils/audit.js";
import { loginSchema, registerCreatorSchema } from "./auth.schemas.js";
import { authenticate, registerCreator } from "./auth.service.js";
import { prisma } from "../../db/prisma.js";
import { acceptBrandInvitationSchema } from "../admin/invitations.schemas.js";
import { acceptBrandInvitation, getInvitationPreview } from "../admin/invitations.service.js";

export const authRouter = Router();

function regenerateSession(req: Request) {
  return new Promise<void>((resolve, reject) => {
    req.session.regenerate((err) => (err ? reject(err) : resolve()));
  });
}

authRouter.post(
  "/register",
  authRateLimit,
  asyncHandler(async (req, res) => {
    const input = registerCreatorSchema.parse(req.body);
    const user = await registerCreator(input);

    await regenerateSession(req);
    req.session.userId = user.id;

    await writeAuditLog({ actorUserId: user.id, action: "USER_REGISTERED", req });

    res.status(201).json({ user });
  }),
);

authRouter.post(
  "/login",
  authRateLimit,
  asyncHandler(async (req, res) => {
    const input = loginSchema.parse(req.body);
    const user = await authenticate(input.email, input.password);

    if (!user) {
      await writeAuditLog({
        action: "USER_LOGIN_FAILED",
        metadata: { email: input.email },
        req,
      });
      res.status(401).json({ error: "Incorrect email or password." });
      return;
    }

    await regenerateSession(req);
    req.session.userId = user.id;

    await writeAuditLog({ actorUserId: user.id, action: "USER_LOGIN_SUCCESS", req });

    res.json({ user });
  }),
);

authRouter.post(
  "/logout",
  asyncHandler(async (req, res) => {
    const userId = req.session.userId;
    await new Promise<void>((resolve, reject) => {
      req.session.destroy((err) => (err ? reject(err) : resolve()));
    });
    res.clearCookie("cl_session");

    if (userId) {
      await writeAuditLog({ actorUserId: userId, action: "USER_LOGOUT", req });
    }

    res.json({ ok: true });
  }),
);

authRouter.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;

    const [creatorProfile, brandProfile] = await Promise.all([
      prisma.creatorProfile.findUnique({ where: { userId } }),
      prisma.brandProfile.findUnique({ where: { userId } }),
    ]);

    res.json({
      user: {
        id: req.user!.id,
        email: req.user!.email,
        role: req.user!.role,
      },
      profile: creatorProfile ?? brandProfile ?? null,
    });
  }),
);

// Public: lets the invite-acceptance page show "You're setting up an
// account for {companyName}" before the brand rep submits a password.
authRouter.get(
  "/brand-invitations/:token",
  asyncHandler(async (req, res) => {
    const preview = await getInvitationPreview(req.params.token);
    res.json({ invitation: preview });
  }),
);

authRouter.post(
  "/brand-invitations/:token/accept",
  authRateLimit,
  asyncHandler(async (req, res) => {
    const input = acceptBrandInvitationSchema.parse(req.body);
    const user = await acceptBrandInvitation(req.params.token, input.password);

    await regenerateSession(req);
    req.session.userId = user.id;

    res.status(201).json({ user });
  }),
);
