import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../middleware/error-handler.js";

export interface ListNotificationsQuery {
  page: number;
  pageSize: number;
  unreadOnly: boolean;
}

function paginate(page: number, pageSize: number) {
  return { skip: (page - 1) * pageSize, take: pageSize };
}

/** Every query here is scoped to `userId` resolved from the caller's own session — never client-supplied — the same ownership pattern used everywhere else in this codebase. */
export async function listNotificationsForUser(userId: string, query: ListNotificationsQuery) {
  const where = { userId, ...(query.unreadOnly ? { readAt: null } : {}) };

  const [items, total, unreadCount] = await prisma.$transaction([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      ...paginate(query.page, query.pageSize),
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);

  return {
    items,
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    unreadCount,
  };
}

export async function markNotificationRead(notificationId: string, userId: string) {
  const notification = await prisma.notification.findUnique({ where: { id: notificationId } });
  // Same response as "doesn't exist" — a user probing another user's
  // notification id should not be able to distinguish "not mine" from
  // "doesn't exist" by response shape.
  if (!notification || notification.userId !== userId) {
    throw new HttpError(404, "Notification not found.");
  }
  if (notification.readAt) return notification;
  return prisma.notification.update({ where: { id: notificationId }, data: { readAt: new Date() } });
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
}
