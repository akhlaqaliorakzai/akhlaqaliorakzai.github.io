import type { NotificationType } from "@prisma/client";
import { prisma } from "../db/prisma.js";

interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  body?: string;
  targetType?: string;
  targetId?: string;
}

/** Never throws — a notification write failure must not break the request that triggered it (same discipline as writeAuditLog). */
export async function createNotification(input: CreateNotificationInput): Promise<void> {
  try {
    await prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body,
        targetType: input.targetType,
        targetId: input.targetId,
      },
    });
  } catch (err) {
    console.error("Failed to create notification", err);
  }
}

/** Fans the same notification out to every ADMIN account — there's no single "admin inbox" user, so every admin needs their own row. */
export async function notifyAdmins(input: Omit<CreateNotificationInput, "userId">): Promise<void> {
  try {
    const admins = await prisma.user.findMany({ where: { role: "ADMIN" }, select: { id: true } });
    if (admins.length === 0) return;
    await prisma.notification.createMany({
      data: admins.map((admin) => ({
        userId: admin.id,
        type: input.type,
        title: input.title,
        body: input.body,
        targetType: input.targetType,
        targetId: input.targetId,
      })),
    });
  } catch (err) {
    console.error("Failed to notify admins", err);
  }
}
