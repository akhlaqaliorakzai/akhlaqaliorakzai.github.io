import { AuditAction } from "@prisma/client";
import { z } from "zod";

/**
 * Validated against the generated Prisma enum object itself
 * (`z.nativeEnum`), not a hand-copied list of string literals — this is the
 * fix for a confirmed bug where a hardcoded list here (and in the frontend's
 * `AuditAction` type) fell out of sync with `schema.prisma`'s `AuditAction`
 * enum across three migrations, silently blocking the `?action=` filter for
 * 13 real, actively-recorded action types (PASSWORD_CHANGED, the brand
 * campaign-review actions, and the full Billing action set). Deriving from
 * `@prisma/client`'s own `AuditAction` runtime object means this can never
 * drift from the schema again — every value Prisma knows about is
 * automatically accepted here with no second list to maintain.
 */
export const listAuditLogQuerySchema = z.object({
  action: z.nativeEnum(AuditAction).optional(),
  targetType: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().positive().max(10_000).default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(25),
});

export type ListAuditLogQuery = z.infer<typeof listAuditLogQuerySchema>;
