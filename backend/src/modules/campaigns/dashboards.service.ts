import { prisma } from "../../db/prisma.js";

/**
 * Every number below is a live `count()` against the real tables — nothing
 * here is hardcoded or estimated, and none of it touches engagement,
 * impressions, or any other metric that would require a real social
 * integration (none exists yet — see docs/INTEGRATION_FEASIBILITY.md).
 */
export async function getAdminDashboard() {
  const [
    totalCampaigns,
    activeCampaigns,
    draftCampaigns,
    completedCampaigns,
    pendingApplications,
    pendingSubmissions,
    submissionsAwaitingBrandReview,
    activeParticipants,
  ] = await Promise.all([
    prisma.campaign.count(),
    prisma.campaign.count({ where: { status: "ACTIVE" } }),
    prisma.campaign.count({ where: { status: "DRAFT" } }),
    prisma.campaign.count({ where: { status: "COMPLETED" } }),
    prisma.campaignApplication.count({ where: { status: "PENDING" } }),
    prisma.submission.count({ where: { status: "SUBMITTED" } }),
    prisma.submission.count({ where: { status: "BRAND_REVIEW" } }),
    prisma.campaignParticipant.count({ where: { status: "ACTIVE" } }),
  ]);

  return {
    totalCampaigns,
    activeCampaigns,
    draftCampaigns,
    completedCampaigns,
    pendingApplications,
    pendingSubmissions,
    submissionsAwaitingBrandReview,
    activeParticipants,
  };
}

export async function getCreatorDashboard(creatorProfileId: string) {
  const [
    availableCampaigns,
    pendingApplications,
    acceptedCampaigns,
    pendingReviews,
    approvedSubmissions,
    changesRequested,
  ] = await Promise.all([
    prisma.campaign.count({ where: { status: "ACTIVE" } }),
    prisma.campaignApplication.count({ where: { creatorProfileId, status: "PENDING" } }),
    prisma.campaignParticipant.count({ where: { creatorProfileId, status: "ACTIVE" } }),
    prisma.submission.count({
      where: { participant: { creatorProfileId }, status: { in: ["SUBMITTED", "BRAND_REVIEW"] } },
    }),
    prisma.submission.count({ where: { participant: { creatorProfileId }, status: "APPROVED" } }),
    prisma.submission.count({ where: { participant: { creatorProfileId }, status: "CHANGES_REQUESTED" } }),
  ]);

  return {
    availableCampaigns,
    pendingApplications,
    acceptedCampaigns,
    pendingReviews,
    approvedSubmissions,
    changesRequested,
  };
}

export async function getBrandDashboard(brandId: string) {
  const [
    totalCampaigns,
    activeCampaigns,
    completedCampaigns,
    participatingCreators,
    submissionsAwaitingReview,
    approvedSubmissions,
    rejectedSubmissions,
    totalDeliverables,
  ] = await Promise.all([
    prisma.campaign.count({ where: { brandId } }),
    prisma.campaign.count({ where: { brandId, status: "ACTIVE" } }),
    prisma.campaign.count({ where: { brandId, status: "COMPLETED" } }),
    prisma.campaignParticipant.count({ where: { campaign: { brandId }, status: "ACTIVE" } }),
    prisma.submission.count({ where: { campaign: { brandId }, status: "BRAND_REVIEW" } }),
    prisma.submission.count({ where: { campaign: { brandId }, status: "APPROVED" } }),
    prisma.submission.count({ where: { campaign: { brandId }, status: "REJECTED" } }),
    prisma.campaignDeliverable.count({ where: { campaign: { brandId } } }),
  ]);

  return {
    totalCampaigns,
    activeCampaigns,
    completedCampaigns,
    participatingCreators,
    submissionsAwaitingReview,
    approvedSubmissions,
    rejectedSubmissions,
    totalDeliverables,
  };
}
