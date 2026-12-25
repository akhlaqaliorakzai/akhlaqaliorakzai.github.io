import type { Prisma } from "@prisma/client";
import type { Request } from "express";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../middleware/error-handler.js";
import { writeAuditLog } from "../../utils/audit.js";
import type {
  CreateCampaignInquiryInput,
  ListCampaignInquiriesQuery,
  UpdateCampaignInquiryStatusInput,
} from "./campaign-inquiries.schemas.js";

/**
 * A populated honeypot never creates a record. Checked outside of the Zod
 * schema's own `.parse()` path deliberately — a Zod validation failure
 * reports an `issues` array naming the exact field that failed, which would
 * tell a bot operator reading the response that a "honeypot" field exists.
 * This throws the exact same generic 400 shape as any other bad request,
 * with no field name or anti-spam wording anywhere in it.
 */
function assertNotSpam(honeypot: string | undefined) {
  if (honeypot) {
    throw new HttpError(400, "Invalid request.");
  }
}

/** Public — creates a standalone inquiry. Never creates a User, BrandProfile, or Campaign. */
export async function createCampaignInquiry(input: CreateCampaignInquiryInput, req?: Request) {
  assertNotSpam(input.honeypot);

  const inquiry = await prisma.campaignInquiry.create({
    data: {
      contactName: input.contactName,
      email: input.email,
      companyName: input.companyName,
      website: input.website,
      objective: input.objective,
      budgetRange: input.budgetRange,
      details: input.details,
    },
  });

  // actorUserId is deliberately null — there is no account involved in a
  // public inquiry submission. writeAuditLog's own `req.ip` capture is the
  // one place this codebase records a submitter's IP; it is never
  // duplicated onto the CampaignInquiry row itself.
  await writeAuditLog({
    actorUserId: null,
    action: "CAMPAIGN_INQUIRY_SUBMITTED",
    targetType: "CampaignInquiry",
    targetId: inquiry.id,
    req,
  });

  return inquiry;
}

/**
 * Admin — paginated, filterable, newest first. Each item also carries
 * `isPossibleDuplicate`: true when its (already-normalized, trimmed +
 * lowercased at submission time) email address appears on more than one
 * CampaignInquiry row anywhere in the table — not just within the current
 * page/filter — without ever loading every inquiry into memory or issuing
 * one query per row. This is computed fresh on every list call, not stored
 * anywhere, and is a flag, never a merge or a block: duplicate submissions
 * are explicitly allowed (see Task 36's approved decision).
 */
export async function listCampaignInquiriesForAdmin(filters: ListCampaignInquiriesQuery) {
  const where: Prisma.CampaignInquiryWhereInput = {
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.search
      ? {
          OR: [
            { contactName: { contains: filters.search, mode: "insensitive" } },
            { email: { contains: filters.search, mode: "insensitive" } },
            { companyName: { contains: filters.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [items, total] = await prisma.$transaction([
    prisma.campaignInquiry.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
    }),
    prisma.campaignInquiry.count({ where }),
  ]);

  // One additional, scoped aggregate query — never N+1, never a full-table
  // scan into memory. Deliberately *not* filtered by `where` above: an
  // inquiry must still be flagged even if its duplicate sibling is hidden
  // by the current status filter or search term.
  const pageEmails = [...new Set(items.map((item) => item.email))];
  const emailCounts =
    pageEmails.length > 0
      ? await prisma.campaignInquiry.groupBy({
          by: ["email"],
          where: { email: { in: pageEmails } },
          _count: { _all: true },
        })
      : [];
  const duplicateEmails = new Set(emailCounts.filter((row) => row._count._all > 1).map((row) => row.email));

  return {
    items: items.map((item) => ({ ...item, isPossibleDuplicate: duplicateEmails.has(item.email) })),
    page: filters.page,
    pageSize: filters.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
  };
}

/** Admin — full detail, including adminNotes/reviewer fields. Never reachable from any public route. */
export async function getCampaignInquiryForAdmin(id: string) {
  const inquiry = await prisma.campaignInquiry.findUnique({
    where: { id },
    include: { reviewedBy: { select: { id: true, email: true } } },
  });
  if (!inquiry) throw new HttpError(404, "Inquiry not found.");
  return inquiry;
}

/**
 * Admin — the one status-and-notes transition endpoint. Reviewer identity
 * always comes from `actorUserId` (the authenticated session's own user id,
 * passed in by the route handler from `req.user!.id`) — there is no
 * parameter here a caller could use to set it to someone else.
 */
export async function updateCampaignInquiryStatus(
  id: string,
  input: UpdateCampaignInquiryStatusInput,
  actorUserId: string,
) {
  const existing = await prisma.campaignInquiry.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, "Inquiry not found.");

  const updated = await prisma.campaignInquiry.update({
    where: { id },
    data: {
      status: input.status,
      adminNotes: input.adminNotes,
      reviewedByUserId: actorUserId,
      reviewedAt: new Date(),
    },
    // Same `include` as getCampaignInquiryForAdmin, so both endpoints
    // return a consistent shape — a caller that re-renders from either
    // response never has to special-case a missing `reviewedBy`.
    include: { reviewedBy: { select: { id: true, email: true } } },
  });

  // Deliberately no contact/company/objective/details content in the audit
  // metadata — only the status transition itself, which is what matters
  // for an audit trail without unnecessarily duplicating inquiry content
  // into a second place.
  await writeAuditLog({
    actorUserId,
    action: "CAMPAIGN_INQUIRY_STATUS_CHANGED",
    targetType: "CampaignInquiry",
    targetId: id,
    metadata: { fromStatus: existing.status, toStatus: input.status },
  });

  return updated;
}
