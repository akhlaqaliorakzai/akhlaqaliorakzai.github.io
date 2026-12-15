import type { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import type { ListAuditLogQuery } from "./audit-log.schemas.js";

/**
 * Read-only. Every write path already exists (`writeAuditLog`, called from
 * 12+ places across every phase) — this is the first and only route that
 * ever reads an `AuditLog` row back out. No new write path is introduced
 * here, so there is no new way for this data to become wrong.
 */
export async function listAuditLogForAdmin(filters: ListAuditLogQuery) {
  const where: Prisma.AuditLogWhereInput = {
    ...(filters.action ? { action: filters.action } : {}),
    ...(filters.targetType ? { targetType: filters.targetType } : {}),
  };

  const [items, total] = await prisma.$transaction([
    prisma.auditLog.findMany({
      where,
      include: { actor: { select: { id: true, email: true, role: true } } },
      orderBy: { createdAt: "desc" },
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
    }),
    prisma.auditLog.count({ where }),
  ]);

  return {
    items,
    page: filters.page,
    pageSize: filters.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
  };
}
