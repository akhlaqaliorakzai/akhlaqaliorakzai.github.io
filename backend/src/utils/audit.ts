import type { AuditAction, Prisma } from "@prisma/client";
import type { Request } from "express";
import { prisma } from "../db/prisma.js";

interface WriteAuditLogInput {
  actorUserId?: string | null;
  action: AuditAction;
  targetType?: string;
  targetId?: string;
  metadata?: Prisma.InputJsonValue;
  req?: Request;
}

/** Never throws — an audit-log write failure must not break the request it's logging. */
export async function writeAuditLog(input: WriteAuditLogInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorUserId: input.actorUserId ?? null,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        metadata: input.metadata,
        ipAddress: input.req?.ip,
      },
    });
  } catch (err) {
    console.error("Failed to write audit log", err);
  }
}
