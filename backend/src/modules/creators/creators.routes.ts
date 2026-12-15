import { Router } from "express";
import { prisma } from "../../db/prisma.js";
import { asyncHandler, HttpError } from "../../middleware/error-handler.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";
import { updateCreatorProfileSchema } from "./creators.schemas.js";
import {
  socialPlatformParamSchema,
  submitSocialMetricsSchema,
  upsertSocialAccountSchema,
} from "../social/social.schemas.js";
import {
  SOCIAL_ACCOUNT_METRICS_INCLUDE,
  getLatestApprovedMetricsForCreator,
  listOwnMetricSubmissions,
  listOwnSocialAccounts,
  submitSocialMetrics,
  upsertSocialAccount,
} from "../social/social.service.js";

export const creatorsRouter = Router();

// Every route below is scoped to req.user.id (from the server-side
// session) — there is no :id param anywhere a creator could substitute
// another creator's identifier. See docs/SECURITY_AND_PRIVACY.md.
creatorsRouter.use(requireAuth, requireRole("CREATOR"));

async function getOwnProfileIdOrThrow(userId: string): Promise<string> {
  const profile = await prisma.creatorProfile.findUnique({ where: { userId }, select: { id: true } });
  if (!profile) throw new HttpError(404, "Creator profile not found.");
  return profile.id;
}

/**
 * True only once a creator has both a country/region and at least an X
 * profile link on file — the two pieces of information email/password
 * registration already requires up front, but that a Google-first
 * registration doesn't have yet (see docs/SOCIAL_AUTH_AND_ANALYTICS.md).
 * Purely informational for the frontend to show a completion prompt; it
 * is not used anywhere as a hard gate on existing campaign features in
 * this phase, so no previously-working flow changes behavior here.
 */
function computeOnboardingComplete(profile: { countryRegion: string | null }, socialAccounts: { platform: string }[]) {
  return Boolean(profile.countryRegion) && socialAccounts.some((a) => a.platform === "X");
}

// Nests each social account's recent submission history (pending, rejected,
// and approved alike) — not just `true` — so the Creator Profile page can
// show a returning creator their real history on first load, without a
// second request. See docs/SOCIAL_AUTH_AND_ANALYTICS.md §10 (this was a
// confirmed gap: the route previously used a shallow `socialAccounts: true`,
// so only submissions added during the current browser session ever showed
// up). `SOCIAL_ACCOUNT_METRICS_INCLUDE` is the same shape `/me/social-accounts`
// already used, kept in one place in social.service.ts.
const PROFILE_INCLUDE = {
  socialAccounts: {
    include: SOCIAL_ACCOUNT_METRICS_INCLUDE,
    orderBy: { createdAt: "asc" as const },
  },
};

creatorsRouter.get(
  "/me",
  asyncHandler(async (req, res) => {
    const profile = await prisma.creatorProfile.findUnique({
      where: { userId: req.user!.id },
      include: PROFILE_INCLUDE,
    });

    if (!profile) throw new HttpError(404, "Creator profile not found.");

    res.json({ profile, onboardingComplete: computeOnboardingComplete(profile, profile.socialAccounts) });
  }),
);

creatorsRouter.patch(
  "/me",
  asyncHandler(async (req, res) => {
    const input = updateCreatorProfileSchema.parse(req.body);

    const profile = await prisma.creatorProfile.update({
      where: { userId: req.user!.id },
      data: input,
      include: PROFILE_INCLUDE,
    });

    res.json({ profile, onboardingComplete: computeOnboardingComplete(profile, profile.socialAccounts) });
  }),
);

// --- Social accounts & manual statistics -----------------------------------

creatorsRouter.get(
  "/me/social-accounts",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnProfileIdOrThrow(req.user!.id);
    const accounts = await listOwnSocialAccounts(creatorProfileId);
    res.json({ accounts });
  }),
);

creatorsRouter.put(
  "/me/social-accounts/:platform",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnProfileIdOrThrow(req.user!.id);
    const { platform } = socialPlatformParamSchema.parse(req.params);
    const input = upsertSocialAccountSchema.parse(req.body);
    const account = await upsertSocialAccount(creatorProfileId, platform, input.profileUrl);
    res.json({ account });
  }),
);

creatorsRouter.post(
  "/me/social-accounts/:platform/metrics",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnProfileIdOrThrow(req.user!.id);
    const { platform } = socialPlatformParamSchema.parse(req.params);
    const input = submitSocialMetricsSchema.parse(req.body);
    const submission = await submitSocialMetrics(creatorProfileId, platform, input, req.user!.id);
    res.status(201).json({ submission });
  }),
);

creatorsRouter.get(
  "/me/social-accounts/:platform/metrics",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnProfileIdOrThrow(req.user!.id);
    const { platform } = socialPlatformParamSchema.parse(req.params);
    const submissions = await listOwnMetricSubmissions(creatorProfileId, platform);
    res.json({ submissions });
  }),
);

creatorsRouter.get(
  "/me/metrics",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnProfileIdOrThrow(req.user!.id);
    const metrics = await getLatestApprovedMetricsForCreator(creatorProfileId);
    res.json({ metrics });
  }),
);
