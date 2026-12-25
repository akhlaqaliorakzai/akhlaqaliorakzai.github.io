import { apiClient } from "./api-client";
import { toQueryString } from "@/utils/query-string";
import type { Notification, NotificationListResult } from "@/types/notification";

/**
 * `NotificationBell` (polls every 45s) and the full `/app/notifications`
 * page each keep their own local unread state — there's no shared store.
 * Without this, marking read from one doesn't update the other until the
 * bell's next poll, so the bell badge can show a stale count for up to 45s
 * right after the user just cleared everything on the full page (found
 * during browser QA). Any caller that mutates read state dispatches this,
 * and anything that wants to stay in sync (just the bell, today) listens.
 */
export const NOTIFICATIONS_CHANGED_EVENT = "notifications:changed";

function notifyChanged() {
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
}

export const notificationsService = {
  list: (params: { page?: number; pageSize?: number; unreadOnly?: boolean } = {}) =>
    apiClient.get<NotificationListResult>(`/api/notifications${toQueryString(params)}`),

  markRead: async (id: string) => {
    const result = await apiClient.post<{ notification: Notification }>(`/api/notifications/${id}/read`, {});
    notifyChanged();
    return result;
  },

  markAllRead: async () => {
    const result = await apiClient.post<{ ok: true }>("/api/notifications/read-all", {});
    notifyChanged();
    return result;
  },
};
