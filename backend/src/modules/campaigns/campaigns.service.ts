import type { Campaign, CampaignStatus, Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../middleware/error-handler.js";
import { slugify } from "../../utils/slug.js";
import { writeAuditLog } from "../../utils/audit.js";
import { isValidCampaignTransition } from "./campaign-lifecycle.js";
import type { CreateCampaignInput, ListCampaignsQuery, UpdateCampaignInput } from "./campaigns.schemas.js";

export async function generateUniqueSlug(title: string): Promise<string> {
  const base = slugify(title) || "campaign";
  let candidate = base;
  let suffix = 1;
  // Small, bounded loop — collisions are rare and this is admin-only,
  // low-frequency write traffic, not a hot path needing a cleverer scheme.
  while (await prisma.campaign.findUnique({ where: { slug: candidate }, select: { id: true } })) {
    suffix += 1;
    candidate = `${base}-${suffix}`;
  }
  return candidate;
}

export async function createCampaign(input: CreateCampaignInput, createdByUserId: string): Promise<Campaign> {
  const brand = await prisma.brandProfile.findUnique({ where: { id: input.brandId } });
  if (!brand) throw new HttpError(400, "Selected brand does not exist.");

  const slug = await generateUniqueSlug(input.title);

  const campaign = await prisma.campaign.create({
    data: {
      brandId: input.brandId,
      createdByUserId,
      title: input.title,
      slug,
      description: input.description,
      objective: input.objective,
      status: input.status,
      startDate: input.startDate ?? null,
      endDate: input.endDate ?? null,
      applicationDeadline: input.applicationDeadline ?? null,
      requirements: input.requirements,
      eligibilityCriteria: input.eligibilityCriteria,
      targetPlatforms: input.targetPlatforms,
      deliverableSummary: input.deliverableSummary ?? null,
      referenceLinks: input.referenceLinks,
      budgetAmount: input.budgetAmount ?? null,
      currency: input.currency,
      participantLimit: input.participantLimit ?? null,
      submissionInstructions: input.submissionInstructions ?? null,
      requiresBrandApproval: input.requiresBrandApproval,
    },
  });

  await writeAuditLog({
    actorUserId: createdByUserId,
    action: "CAMPAIGN_CREATED",
    targetType: "Campaign",
    targetId: campaign.id,
    metadata: { title: campaign.title, status: campaign.status },
  });

  return campaign;
}

export async function getCampaignOrThrow(id: string): Promise<Campaign> {
  const campaign = await prisma.campaign.findUnique({ where: { id } });
  if (!campaign) throw new HttpError(404, "Campaign not found.");
  return campaign;
}

/** Used only by the three GET /:id detail routes (admin/creator/brand) — adds the brand's public-safe company name so every detail view can show it without a second request. */
export async function getCampaignDetailOrThrow(id: string) {
  const campaign = await prisma.campaign.findUnique({
    where: { id },
    include: { brand: { select: { id: true, companyName: true } } },
  });
  if (!campaign) throw new HttpError(404, "Campaign not found.");
  return campaign;
}

export async function updateCampaign(
  id: string,
  input: UpdateCampaignInput,
  actorUserId: string,
): Promise<Campaign> {
  await getCampaignOrThrow(id);

  const campaign = await prisma.campaign.update({
    where: { id },
    data: input,
  });

  await writeAuditLog({
    actorUserId,
    action: "CAMPAIGN_UPDATED",
    targetType: "Campaign",
    targetId: campaign.id,
  });

  return campaign;
}

export async function changeCampaignStatus(
  id: string,
  nextStatus: CampaignStatus,
  actorUserId: string,
): Promise<Campaign> {
  const current = await getCampaignOrThrow(id);

  if (!isValidCampaignTransition(current.status, nextStatus)) {
    throw new HttpError(409, `Cannot move a campaign from ${current.status} to ${nextStatus}.`);
  }

  // `reviewStatus` is null for every admin-created campaign (never part of
  // the Phase 3 brand-review workflow at all) — those keep their existing,
  // unrestricted activation behavior. A brand-authored campaign (non-null
  // reviewStatus) must have passed Admin review before it's allowed to
  // become ACTIVE; PENDING_REVIEW, REJECTED, CHANGES_REQUESTED, and DRAFT
  // reviews all block it, exactly like an invalid CampaignStatus transition
  // — this never touches reviewStatus itself, only gates the one transition.
  if (nextStatus === "ACTIVE" && current.reviewStatus !== null && current.reviewStatus !== "APPROVED") {
    throw new HttpError(409, "This campaign's review has not been approved, so it cannot be activated.");
  }

  const campaign = await prisma.campaign.update({
    where: { id },
    data: { status: nextStatus },
  });

  await writeAuditLog({
    actorUserId,
    action: "CAMPAIGN_STATUS_CHANGED",
    targetType: "Campaign",
    targetId: campaign.id,
    metadata: { from: current.status, to: nextStatus },
  });

  return campaign;
}

/**
 * The one shared "can this creator currently apply?" predicate — a Prisma
 * `where` filter (a database-level predicate, not a per-row JS boolean
 * check), so it composes correctly with both `count()` and paginated
 * `findMany()` without breaking totals. Used consistently by the Creator
 * Dashboard's available-campaign count and the Discovery list/count — the
 * one place either should ever decide this.
 *
 * Excludes a campaign if: it isn't ACTIVE; its application deadline has
 * already passed; this creator has any application row at all for it,
 * regardless of that application's status (PENDING/ACCEPTED/REJECTED/
 * WITHDRAWN all count — reapplying isn't supported, see
 * CampaignApplication's own schema comment); or this creator is already an
 * ACTIVE participant (checked independently of the application check,
 * since `CampaignParticipant.applicationId` is nullable — an admin can
 * assign a participant directly with no CampaignApplication row at all).
 *
 * Deliberately does not touch My Applications / My Campaigns — those are
 * historical views (`listApplicationsForCreator`, `listParticipationsForCreator`)
 * and must keep showing withdrawn/rejected/removed history unfiltered.
 */
export function isCampaignAppliableByCreator(creatorProfileId: string): Prisma.CampaignWhereInput {
  return {
    status: "ACTIVE",
    OR: [{ applicationDeadline: null }, { applicationDeadline: { gte: new Date() } }],
    applications: { none: { creatorProfileId } },
    participants: { none: { creatorProfileId, status: "ACTIVE" } },
  };
}

function buildSearchFilter(search: string | undefined): Prisma.CampaignWhereInput {
  if (!search) return {};
  return {
    OR: [
      { title: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
    ],
  };
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

function paginate(page: number, pageSize: number) {
  return { skip: (page - 1) * pageSize, take: pageSize };
}

function toPaginatedResult<T>(items: T[], total: number, page: number, pageSize: number): PaginatedResult<T> {
  return { items, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

/** Admin: full visibility, any status, any brand. */
export async function listCampaignsForAdmin(query: ListCampaignsQuery) {
  const where: Prisma.CampaignWhereInput = {
    ...buildSearchFilter(query.search),
    ...(query.status ? { status: query.status } : {}),
    ...(query.reviewStatus ? { reviewStatus: query.reviewStatus } : {}),
    ...(query.brandId ? { brandId: query.brandId } : {}),
    ...(query.platform ? { targetPlatforms: { has: query.platform } } : {}),
  };

  const [items, total] = await prisma.$transaction([
    prisma.campaign.findMany({
      where,
      include: { brand: { select: { id: true, companyName: true } } },
      orderBy: { createdAt: "desc" },
      ...paginate(query.page, query.pageSize),
    }),
    prisma.campaign.count({ where }),
  ]);

  return toPaginatedResult(items, total, query.page, query.pageSize);
}

/**
 * Creator-facing discovery: ACTIVE only (per confirmed visibility rule —
 * DRAFT/PAUSED/COMPLETED/ARCHIVED are excluded from discovery; PAUSED
 * campaigns specifically cannot accept new applications, so there's no
 * reason to surface them in search either). Never includes brand contact
 * details — only the public-safe `companyName`.
 */
export async function listCampaignsForCreator(query: ListCampaignsQuery, creatorProfileId: string) {
  // Combined via `AND`, not object-spread — `isCampaignAppliableByCreator`
  // and `buildSearchFilter` can each independently carry their own
  // top-level `OR`, and spreading both into one object would let the
  // second silently replace the first's `OR` key instead of combining
  // with it.
  const where: Prisma.CampaignWhereInput = {
    AND: [
      isCampaignAppliableByCreator(creatorProfileId),
      buildSearchFilter(query.search),
      ...(query.platform ? [{ targetPlatforms: { has: query.platform } }] : []),
    ],
  };

  const [items, total] = await prisma.$transaction([
    prisma.campaign.findMany({
      where,
      select: {
        id: true,
        title: true,
        slug: true,
        description: true,
        objective: true,
        status: true,
        startDate: true,
        endDate: true,
        applicationDeadline: true,
        requirements: true,
        eligibilityCriteria: true,
        targetPlatforms: true,
        deliverableSummary: true,
        referenceLinks: true,
        budgetAmount: true,
        currency: true,
        participantLimit: true,
        submissionInstructions: true,
        requiresBrandApproval: true,
        createdAt: true,
        brand: { select: { companyName: true } },
      },
      orderBy: { createdAt: "desc" },
      ...paginate(query.page, query.pageSize),
    }),
    prisma.campaign.count({ where }),
  ]);

  return toPaginatedResult(items, total, query.page, query.pageSize);
}

/** Brand: only their own campaigns, any status — a brand should see its own drafts-in-progress too, but this never includes another brand's rows (brandId is always the caller's own, never client-supplied). */
export async function listCampaignsForBrand(brandId: string, query: ListCampaignsQuery) {
  const where: Prisma.CampaignWhereInput = {
    brandId,
    ...buildSearchFilter(query.search),
    ...(query.status ? { status: query.status } : {}),
    ...(query.reviewStatus ? { reviewStatus: query.reviewStatus } : {}),
  };

  const [items, total] = await prisma.$transaction([
    prisma.campaign.findMany({
      where,
      orderBy: { createdAt: "desc" },
      ...paginate(query.page, query.pageSize),
    }),
    prisma.campaign.count({ where }),
  ]);

  return toPaginatedResult(items, total, query.page, query.pageSize);
}
