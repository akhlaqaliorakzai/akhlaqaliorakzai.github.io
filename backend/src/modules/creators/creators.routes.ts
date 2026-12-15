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
  syncSocialMetricsFromApi,
  upsertSocialAccount,
} from "../social/social.service.js";
import { redeemReferralCodeSchema } from "../referrals/referrals.schemas.js";
import { getOwnReferralInfo, redeemReferralCode } from "../referrals/referrals.service.js";
import { createWalletSchema, updateWalletSchema } from "../wallets/wallets.schemas.js";
import { createWallet, deleteWallet, listOwnWallets, updateWallet } from "../wallets/wallets.service.js";
import { getOwnEarningsSummary, listOwnPayments } from "../payments/payments.service.js";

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

/**
 * A simple, transparent 0-100 "how filled in is this profile" signal —
 * five equally-weighted, genuinely-present-or-not checks. Deliberately
 * NOT a business rule or eligibility gate (nothing reads this to decide
 * campaign access) — purely descriptive, for the Profile page's
 * completeness meter. Never factors in anything that isn't a real,
 * stored field (no fabricated "engagement" or "quality" component).
 */
function computeProfileCompleteness(
  profile: { displayName: string; countryRegion: string | null; bio: string },
  socialAccounts: { platform: string }[],
): number {
  const checks = [
    Boolean(profile.displayName.trim()),
    Boolean(profile.countryRegion),
    Boolean(profile.bio.trim()),
    socialAccounts.some((a) => a.platform === "X"),
    socialAccounts.some((a) => a.platform !== "X"),
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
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

    res.json({
      profile,
      onboardingComplete: computeOnboardingComplete(profile, profile.socialAccounts),
      profileCompleteness: computeProfileCompleteness(profile, profile.socialAccounts),
    });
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

    res.json({
      profile,
      onboardingComplete: computeOnboardingComplete(profile, profile.socialAccounts),
      profileCompleteness: computeProfileCompleteness(profile, profile.socialAccounts),
    });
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

// Genuinely free, officially-supported automatic sync — YouTube only (see
// social/youtube.service.ts and docs/PHASE5_CREATOR_DISCOVERY.md). Any
// other platform gets a clear "not available" error, never a fake sync.
creatorsRouter.post(
  "/me/social-accounts/:platform/sync",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnProfileIdOrThrow(req.user!.id);
    const { platform } = socialPlatformParamSchema.parse(req.params);
    const result = await syncSocialMetricsFromApi(creatorProfileId, platform, req.user!.id);
    res.status(201).json(result);
  }),
);

// --- Referrals ---------------------------------------------------------------
// No commission amount appears anywhere below — see
// docs/OPEN_CLIENT_QUESTIONS.md §19. This is relationship record-keeping only.

creatorsRouter.get(
  "/me/referrals",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnProfileIdOrThrow(req.user!.id);
    const info = await getOwnReferralInfo(creatorProfileId);
    res.json(info);
  }),
);

creatorsRouter.post(
  "/me/referrals/redeem",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnProfileIdOrThrow(req.user!.id);
    const input = redeemReferralCodeSchema.parse(req.body);
    const referral = await redeemReferralCode(creatorProfileId, input.code, req.user!.id);
    res.status(201).json({ referral });
  }),
);

// --- Wallets -------------------------------------------------------------
// Independent/self-custody addresses only — never a private key or seed
// phrase, and never verified in this phase (see
// docs/OPEN_CLIENT_QUESTIONS.md §21). Only the owning creator can
// add/edit/remove their own wallets; Admin's view (admin-wallets.routes.ts)
// is read-only.

creatorsRouter.get(
  "/me/wallets",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnProfileIdOrThrow(req.user!.id);
    const wallets = await listOwnWallets(creatorProfileId);
    res.json({ wallets });
  }),
);

creatorsRouter.post(
  "/me/wallets",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnProfileIdOrThrow(req.user!.id);
    const input = createWalletSchema.parse(req.body);
    const wallet = await createWallet(creatorProfileId, input, req.user!.id);
    res.status(201).json({ wallet });
  }),
);

creatorsRouter.patch(
  "/me/wallets/:walletId",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnProfileIdOrThrow(req.user!.id);
    const input = updateWalletSchema.parse(req.body);
    const wallet = await updateWallet(req.params.walletId, creatorProfileId, input, req.user!.id);
    res.json({ wallet });
  }),
);

creatorsRouter.delete(
  "/me/wallets/:walletId",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnProfileIdOrThrow(req.user!.id);
    await deleteWallet(req.params.walletId, creatorProfileId, req.user!.id);
    res.json({ ok: true });
  }),
);

// --- Earnings & payments ---------------------------------------------------
// Read-only for the creator — every Payment row is admin-created and
// admin-status-managed (admin-payments.routes.ts). Nothing here is ever
// derived from a campaign/submission approval automatically; see
// docs/OPEN_CLIENT_QUESTIONS.md §23.

creatorsRouter.get(
  "/me/payments",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnProfileIdOrThrow(req.user!.id);
    const payments = await listOwnPayments(creatorProfileId);
    res.json({ payments });
  }),
);

creatorsRouter.get(
  "/me/earnings",
  asyncHandler(async (req, res) => {
    const creatorProfileId = await getOwnProfileIdOrThrow(req.user!.id);
    const summary = await getOwnEarningsSummary(creatorProfileId);
    res.json({ summary });
  }),
);
