import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { AlertCircle, Bell, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/app/providers/auth-provider";
import { resolveNotificationRoute } from "@/features/notifications/resolve-notification-route";
import { NOTIFICATIONS_CHANGED_EVENT, notificationsService } from "@/services/notifications.service";
import type { Notification, NotificationListResult } from "@/types/notification";
import { formatDate } from "@/utils/format";

// Same cadence as the bell, and for the same reason — polling, not a
// websocket/SSE connection, per this project's "no real-time external
// infrastructure" constraint.
const POLL_INTERVAL_MS = 45_000;

export default function NotificationsPage() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<NotificationListResult | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);
  // Lets the mount-once polling effect below always read the *current*
  // page without needing to tear down and recreate its interval every
  // time the creator changes pages (which would both restart the 45s
  // countdown pointlessly and risk overlapping intervals).
  const pageRef = useRef(page);
  pageRef.current = page;

  function refresh(opts: { isRetry?: boolean; silent?: boolean } = {}) {
    const requestId = ++requestIdRef.current;
    if (opts.isRetry) setIsRetrying(true);
    notificationsService
      .list({ page: pageRef.current, pageSize: 20 })
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setResult(res);
        setHasError(false);
        hasLoadedOnceRef.current = true;
      })
      .catch((err) => {
        console.error("Failed to load notifications", err);
        if (requestId !== requestIdRef.current) return;
        // Only the very first load ever failing earns the full-page error
        // state below. A later failure (an explicit page change, or a
        // silent background poll) never discards content the creator can
        // already see — a page-change failure gets a toast since it was a
        // direct action; a silent poll failure stays silent, exactly like
        // the bell's own background-poll handling.
        if (hasLoadedOnceRef.current) {
          if (!opts.silent) {
            toast.error("Couldn't load that page of notifications", { description: "Showing what was last loaded." });
          }
        } else {
          setHasError(true);
        }
      })
      .finally(() => {
        if (requestId !== requestIdRef.current) return;
        if (opts.isRetry) setIsRetrying(false);
      });
  }

  // Explicit load: on mount, and whenever the creator changes pages.
  useEffect(() => {
    refresh();
  }, [page]);

  // Background polling + cross-tab sync with the bell — set up once,
  // never torn down/recreated by page changes (see pageRef above).
  useEffect(() => {
    function poll() {
      refresh({ silent: true });
    }
    const interval = setInterval(poll, POLL_INTERVAL_MS);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, poll);
    return () => {
      clearInterval(interval);
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, poll);
    };
  }, []);

  async function handleSelect(notification: Notification) {
    if (!session) return;
    const wasUnread = !notification.readAt;
    if (wasUnread) {
      await notificationsService.markRead(notification.id);
      refresh();
    }
    const destination = await resolveNotificationRoute(session.role, notification);
    if (destination) {
      navigate(destination);
      return;
    }
    toast.message(wasUnread ? "Marked as read" : "No further details to open for this notification");
  }

  async function handleMarkAllRead() {
    await notificationsService.markAllRead();
    refresh();
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Notifications</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Updates on your campaigns, submissions, billing, and other account activity.
          </p>
        </div>
        {result && result.unreadCount > 0 && (
          <Button variant="secondary" size="sm" onClick={() => void handleMarkAllRead()}>
            <CheckCheck className="h-3.5 w-3.5" />
            Mark all read
          </Button>
        )}
      </div>

      {hasError && result === null ? (
        <EmptyState
          icon={AlertCircle}
          title="Couldn't load your notifications"
          description="Something went wrong reaching the server. Check your connection and try again."
          actionLabel="Retry"
          onAction={() => refresh({ isRetry: true })}
          isActionLoading={isRetrying}
        />
      ) : result === null ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      ) : result.items.length === 0 ? (
        <EmptyState icon={Bell} title="No notifications yet" description="Updates on your account activity will show up here." />
      ) : (
        <>
          <div className="flex flex-col gap-2">
            {result.items.map((n) => (
              <Card
                key={n.id}
                onClick={() => void handleSelect(n)}
                className={`flex cursor-pointer items-start gap-3 p-4 transition-colors hover:border-accent-violet/40 ${
                  n.readAt ? "" : "border-accent-violet/30"
                }`}
              >
                {!n.readAt && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent-fuchsia" />}
                <div className={n.readAt ? "ml-5 min-w-0 flex-1" : "min-w-0 flex-1"}>
                  <p className={`break-words ${n.readAt ? "text-sm text-muted-foreground" : "text-sm font-medium"}`}>{n.title}</p>
                  {n.body && <p className="mt-0.5 break-words text-sm text-muted-foreground">{n.body}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">{formatDate(n.createdAt)}</p>
                </div>
              </Card>
            ))}
          </div>
          <Pagination page={result.page} totalPages={result.totalPages} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
