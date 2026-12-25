import { Router, type Request } from "express";
import { asyncHandler } from "../../middleware/error-handler.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { authRateLimit } from "../../middleware/rate-limit.js";
import { applyRememberMe } from "../../middleware/session.js";
import { writeAuditLog } from "../../utils/audit.js";
import { changePasswordSchema, googleSignInSchema, loginSchema, registerCreatorSchema } from "./auth.schemas.js";
import { authenticate, changePassword, registerCreator } from "./auth.service.js";
import { findOrCreateOrLinkGoogleUser, isGoogleSignInConfigured, verifyGoogleIdToken } from "./google.service.js";
import { prisma } from "../../db/prisma.js";
import { acceptBrandInvitationSchema } from "../admin/invitations.schemas.js";
import { acceptBrandInvitation, getInvitationPreview } from "../admin/invitations.service.js";
import { isYoutubeSyncConfigured } from "../social/youtube.service.js";
import { computeOnboardingComplete } from "../creators/onboarding.js";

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
    applyRememberMe(req, input.rememberMe);

    await writeAuditLog({ actorUserId: user.id, action: "USER_LOGIN_SUCCESS", req });

    res.json({ user });
  }),
);

// Public: lets the frontend show real sign-in buttons/sync actions only
// for what's actually configured/implemented, instead of a broken or fake
// one. See docs/SOCIAL_AUTH_AND_ANALYTICS.md for the feasibility findings
// behind X's permanently-disabled state, and
// docs/PHASE5_CREATOR_DISCOVERY.md for the YouTube entry.
authRouter.get(
  "/providers",
  asyncHandler(async (_req, res) => {
    res.json({
      google: isGoogleSignInConfigured()
        ? { enabled: true }
        : { enabled: false, reason: "Google sign-in is not configured on this server yet." },
      x: {
        enabled: false,
        reason:
          "X sign-in requires a billable X API user-lookup call to identify who signed in " +
          "(GET /2/users/me, billed as a \"user read\"/\"profile lookup\" under X's current " +
          "pay-per-use API pricing, with no free tier available to newly created developer " +
          "apps). Disabled under the zero-paid-services policy — see " +
          "docs/SOCIAL_AUTH_AND_ANALYTICS.md.",
      },
      youtube: isYoutubeSyncConfigured()
        ? { enabled: true }
        : { enabled: false, reason: "YouTube sync is not configured on this server yet." },
    });
  }),
);

authRouter.post(
  "/google",
  authRateLimit,
  asyncHandler(async (req, res) => {
    const input = googleSignInSchema.parse(req.body);
    const identity = await verifyGoogleIdToken(input.idToken);
    const { user, created } = await findOrCreateOrLinkGoogleUser(identity);

    await regenerateSession(req);
    req.session.userId = user.id;
    applyRememberMe(req, input.rememberMe);

    await writeAuditLog({
      actorUserId: user.id,
      action: created ? "USER_REGISTERED" : "USER_LOGIN_SUCCESS",
      metadata: { provider: "GOOGLE" },
      req,
    });

    res.status(created ? 201 : 200).json({ user });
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

    const [creatorProfile, brandProfile, userRow] = await Promise.all([
      prisma.creatorProfile.findUnique({
        where: { userId },
        include: { socialAccounts: { select: { platform: true } } },
      }),
      prisma.brandProfile.findUnique({ where: { userId } }),
      prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true } }),
    ]);

    // `null` for Brand/Admin (the concept doesn't apply to them) — never
    // silently treated as "complete." See creators/onboarding.ts.
    const onboardingComplete = creatorProfile
      ? computeOnboardingComplete(creatorProfile, creatorProfile.socialAccounts)
      : null;

    res.json({
      user: {
        id: req.user!.id,
        email: req.user!.email,
        role: req.user!.role,
      },
      profile: creatorProfile ?? brandProfile ?? null,
      onboardingComplete,
      // Lets the frontend show "Set a password" vs "Change password" —
      // false only for a Google-only Creator (see changePassword() in
      // auth.service.ts).
      hasPassword: Boolean(userRow.passwordHash),
    });
  }),
);

authRouter.post(
  "/change-password",
  requireAuth,
  authRateLimit,
  asyncHandler(async (req, res) => {
    const input = changePasswordSchema.parse(req.body);
    await changePassword(req.user!.id, input.currentPassword, input.newPassword, req.sessionID);
    res.json({ ok: true });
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
