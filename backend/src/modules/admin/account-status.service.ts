import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../middleware/error-handler.js";
import { writeAuditLog } from "../../utils/audit.js";

/**
 * The actual enforcement of `isActive` already exists and runs on every
 * request (`require-auth.ts` re-checks it fresh from the DB and
 * invalidates the session immediately if false) — this is the first and
 * only place that ever *sets* it. Deactivating a creator or brand only
 * blocks their login/API access going forward; it does not touch, cancel,
 * or hide any of their existing campaigns, submissions, payments, or
 * referrals — an admin who needs to unwind those does so through the
 * existing per-feature admin actions, not as an automatic side effect
 * here. There is deliberately no equivalent route for an ADMIN user: only
 * creator/brand profile ids are accepted below, so there is no path for
 * an admin to deactivate another admin (or themselves) through this
 * endpoint.
 */
async function setUserActiveStatus(userId: string, isActive: boolean, adminUserId: string) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: { isActive },
    select: { id: true, email: true, role: true, isActive: true },
  });

  await writeAuditLog({
    actorUserId: adminUserId,
    action: isActive ? "USER_REACTIVATED" : "USER_DEACTIVATED",
    targetType: "User",
    targetId: user.id,
    metadata: { role: user.role },
  });

  return user;
}

export async function setCreatorActiveStatus(creatorProfileId: string, isActive: boolean, adminUserId: string) {
  const profile = await prisma.creatorProfile.findUnique({
    where: { id: creatorProfileId },
    select: { userId: true },
  });
  if (!profile) throw new HttpError(404, "Creator not found.");
  return setUserActiveStatus(profile.userId, isActive, adminUserId);
}

export async function setBrandActiveStatus(brandProfileId: string, isActive: boolean, adminUserId: string) {
  const profile = await prisma.brandProfile.findUnique({
    where: { id: brandProfileId },
    select: { userId: true },
  });
  if (!profile) throw new HttpError(404, "Brand not found.");
  return setUserActiveStatus(profile.userId, isActive, adminUserId);
}
