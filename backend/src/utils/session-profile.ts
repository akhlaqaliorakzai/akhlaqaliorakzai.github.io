import { prisma } from "../db/prisma.js";
import { HttpError } from "../middleware/error-handler.js";

/**
 * Resolves the authenticated user's own CreatorProfile/BrandProfile id from
 * their session-derived User id. Used throughout the campaigns module so
 * every creator/brand-scoped query is keyed off this — never off anything
 * the client sends — which is the actual mechanism that prevents Creator A
 * or Brand A from acting as Creator B / Brand B (see docs/SECURITY_AND_PRIVACY.md).
 */
export async function getOwnCreatorProfileIdOrThrow(userId: string): Promise<string> {
  const profile = await prisma.creatorProfile.findUnique({ where: { userId }, select: { id: true } });
  if (!profile) throw new HttpError(404, "Creator profile not found.");
  return profile.id;
}

export async function getOwnBrandProfileIdOrThrow(userId: string): Promise<string> {
  const profile = await prisma.brandProfile.findUnique({ where: { userId }, select: { id: true } });
  if (!profile) throw new HttpError(404, "Brand profile not found.");
  return profile.id;
}
