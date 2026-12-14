-- Phase 2: campaign management. Hand-authored for the same reason as the
-- init migration (see its header comment) — treat as the committed
-- baseline; `prisma migrate dev`/`deploy` on a normal machine works as usual
-- from here on.

-- AlterEnum: extend AuditAction with campaign-related actions.
ALTER TYPE "AuditAction" ADD VALUE 'CAMPAIGN_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'CAMPAIGN_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE 'CAMPAIGN_STATUS_CHANGED';
ALTER TYPE "AuditAction" ADD VALUE 'CAMPAIGN_APPLICATION_SUBMITTED';
ALTER TYPE "AuditAction" ADD VALUE 'CAMPAIGN_APPLICATION_WITHDRAWN';
ALTER TYPE "AuditAction" ADD VALUE 'CAMPAIGN_APPLICATION_DECIDED';
ALTER TYPE "AuditAction" ADD VALUE 'CAMPAIGN_PARTICIPANT_ASSIGNED';
ALTER TYPE "AuditAction" ADD VALUE 'CAMPAIGN_PARTICIPANT_REMOVED';
ALTER TYPE "AuditAction" ADD VALUE 'CAMPAIGN_DELIVERABLE_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'CAMPAIGN_DELIVERABLE_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE 'SUBMISSION_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'SUBMISSION_RESUBMITTED';
ALTER TYPE "AuditAction" ADD VALUE 'SUBMISSION_REVIEWED';

-- CreateEnum
CREATE TYPE "CampaignStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "CampaignApplicationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "ParticipantStatus" AS ENUM ('ACTIVE', 'REMOVED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "SubmissionStatus" AS ENUM ('SUBMITTED', 'ADMIN_REVIEW', 'BRAND_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ReviewerRole" AS ENUM ('ADMIN', 'BRAND');

-- CreateEnum
CREATE TYPE "ReviewDecision" AS ENUM ('FORWARDED_TO_BRAND', 'APPROVED', 'REJECTED', 'CHANGES_REQUESTED');

-- CreateTable
CREATE TABLE "Campaign" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "objective" TEXT NOT NULL,
    "status" "CampaignStatus" NOT NULL DEFAULT 'DRAFT',
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "applicationDeadline" TIMESTAMP(3),
    "requirements" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "eligibilityCriteria" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "targetPlatforms" "SocialPlatform"[] NOT NULL DEFAULT ARRAY[]::"SocialPlatform"[],
    "deliverableSummary" TEXT,
    "referenceLinks" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "budgetAmount" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "participantLimit" INTEGER,
    "submissionInstructions" TEXT,
    "requiresBrandApproval" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Campaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignDeliverable" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "platform" "SocialPlatform",
    "instructions" TEXT,
    "dueDate" TIMESTAMP(3),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CampaignDeliverable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignApplication" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "creatorProfileId" TEXT NOT NULL,
    "status" "CampaignApplicationStatus" NOT NULL DEFAULT 'PENDING',
    "message" TEXT,
    "reviewedByUserId" TEXT,
    "reviewNote" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "withdrawnAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CampaignApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignParticipant" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "creatorProfileId" TEXT NOT NULL,
    "applicationId" TEXT,
    "status" "ParticipantStatus" NOT NULL DEFAULT 'ACTIVE',
    "addedByUserId" TEXT NOT NULL,
    "removedAt" TIMESTAMP(3),
    "removedReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CampaignParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Submission" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "deliverableId" TEXT NOT NULL,
    "status" "SubmissionStatus" NOT NULL DEFAULT 'SUBMITTED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Submission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubmissionVersion" (
    "id" TEXT NOT NULL,
    "submissionId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "postUrl" TEXT NOT NULL,
    "platform" "SocialPlatform" NOT NULL,
    "caption" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubmissionVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubmissionReview" (
    "id" TEXT NOT NULL,
    "submissionId" TEXT NOT NULL,
    "reviewerUserId" TEXT NOT NULL,
    "reviewerRole" "ReviewerRole" NOT NULL,
    "decision" "ReviewDecision" NOT NULL,
    "comments" TEXT,
    "previousStatus" "SubmissionStatus" NOT NULL,
    "newStatus" "SubmissionStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubmissionReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Campaign_slug_key" ON "Campaign"("slug");
CREATE INDEX "Campaign_brandId_idx" ON "Campaign"("brandId");
CREATE INDEX "Campaign_status_idx" ON "Campaign"("status");

CREATE INDEX "CampaignDeliverable_campaignId_idx" ON "CampaignDeliverable"("campaignId");

CREATE UNIQUE INDEX "CampaignApplication_campaignId_creatorProfileId_key" ON "CampaignApplication"("campaignId", "creatorProfileId");
CREATE INDEX "CampaignApplication_campaignId_idx" ON "CampaignApplication"("campaignId");
CREATE INDEX "CampaignApplication_creatorProfileId_idx" ON "CampaignApplication"("creatorProfileId");
CREATE INDEX "CampaignApplication_status_idx" ON "CampaignApplication"("status");

CREATE UNIQUE INDEX "CampaignParticipant_applicationId_key" ON "CampaignParticipant"("applicationId");
CREATE UNIQUE INDEX "CampaignParticipant_campaignId_creatorProfileId_key" ON "CampaignParticipant"("campaignId", "creatorProfileId");
CREATE INDEX "CampaignParticipant_campaignId_idx" ON "CampaignParticipant"("campaignId");
CREATE INDEX "CampaignParticipant_creatorProfileId_idx" ON "CampaignParticipant"("creatorProfileId");

CREATE UNIQUE INDEX "Submission_participantId_deliverableId_key" ON "Submission"("participantId", "deliverableId");
CREATE INDEX "Submission_campaignId_idx" ON "Submission"("campaignId");
CREATE INDEX "Submission_participantId_idx" ON "Submission"("participantId");
CREATE INDEX "Submission_deliverableId_idx" ON "Submission"("deliverableId");
CREATE INDEX "Submission_status_idx" ON "Submission"("status");

CREATE UNIQUE INDEX "SubmissionVersion_submissionId_versionNumber_key" ON "SubmissionVersion"("submissionId", "versionNumber");
CREATE INDEX "SubmissionVersion_submissionId_idx" ON "SubmissionVersion"("submissionId");

CREATE INDEX "SubmissionReview_submissionId_idx" ON "SubmissionReview"("submissionId");

-- AddForeignKey
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "BrandProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CampaignDeliverable" ADD CONSTRAINT "CampaignDeliverable_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CampaignApplication" ADD CONSTRAINT "CampaignApplication_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CampaignApplication" ADD CONSTRAINT "CampaignApplication_creatorProfileId_fkey" FOREIGN KEY ("creatorProfileId") REFERENCES "CreatorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CampaignApplication" ADD CONSTRAINT "CampaignApplication_reviewedByUserId_fkey" FOREIGN KEY ("reviewedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "CampaignParticipant" ADD CONSTRAINT "CampaignParticipant_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CampaignParticipant" ADD CONSTRAINT "CampaignParticipant_creatorProfileId_fkey" FOREIGN KEY ("creatorProfileId") REFERENCES "CreatorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CampaignParticipant" ADD CONSTRAINT "CampaignParticipant_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "CampaignApplication"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CampaignParticipant" ADD CONSTRAINT "CampaignParticipant_addedByUserId_fkey" FOREIGN KEY ("addedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Submission" ADD CONSTRAINT "Submission_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Submission" ADD CONSTRAINT "Submission_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "CampaignParticipant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Submission" ADD CONSTRAINT "Submission_deliverableId_fkey" FOREIGN KEY ("deliverableId") REFERENCES "CampaignDeliverable"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SubmissionVersion" ADD CONSTRAINT "SubmissionVersion_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "Submission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SubmissionReview" ADD CONSTRAINT "SubmissionReview_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "Submission"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SubmissionReview" ADD CONSTRAINT "SubmissionReview_reviewerUserId_fkey" FOREIGN KEY ("reviewerUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
