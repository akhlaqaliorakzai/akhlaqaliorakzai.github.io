import type { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import type { ListBrandsQuery } from "./brands-directory.schemas.js";

/**
 * Admin brand directory search — additive alongside the existing
 * unpaginated `GET /brands` (admin.routes.ts), which two picker dropdowns
 * (admin-invoice-form, campaign-form) depend on byte-for-byte and is
 * deliberately left unchanged. Searches companyName, contactName, and the
 * associated user's email — the same three fields already shown on every
 * brand row today; nothing newly exposed, same pattern as
 * listCreatorsForAdmin in creators-directory.service.ts.
 */
export async function searchBrandsForAdmin(filters: ListBrandsQuery) {
  const where: Prisma.BrandProfileWhereInput = {
    ...(filters.search
      ? {
          OR: [
            { companyName: { contains: filters.search, mode: "insensitive" } },
            { contactName: { contains: filters.search, mode: "insensitive" } },
            { user: { email: { contains: filters.search, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const [items, total] = await prisma.$transaction([
    prisma.brandProfile.findMany({
      where,
      include: {
        user: { select: { email: true, isActive: true, createdAt: true } },
        referredByCreator: { select: { id: true, displayName: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
    }),
    prisma.brandProfile.count({ where }),
  ]);

  return {
    items,
    page: filters.page,
    pageSize: filters.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
  };
}
