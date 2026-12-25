import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Bell, CheckCheck } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/app/providers/auth-provider";
import { APP_ROUTES } from "@/constants/app-routes";
import { resolveNotificationRoute } from "@/features/notifications/resolve-notification-route";
import { NOTIFICATIONS_CHANGED_EVENT, notificationsService } from "@/services/notifications.service";
import type { Notification } from "@/types/notification";
import { formatDate } from "@/utils/format";

// Polling, not a websocket/SSE connection — "no real-time external
// infrastructure" per the brief. 45s keeps this a same-origin, low-traffic
// poll of our own API, not an external service.
const POLL_INTERVAL_MS = 45_000;

// Caps the dropdown so it can never extend past the viewport: Radix sets
// this CSS variable to the real, collision-aware space between the
// trigger and whichever viewport edge the content is opening toward
// (flips automatically near the top/bottom of a short screen), so this
// adapts per-viewport rather than assuming a fixed pixel height. The 28rem
// ceiling just keeps it from looking absurdly tall on a very large screen
// — on a normal screen the Radix-computed value is almost always smaller
// and wins.
const DROPDOWN_MAX_HEIGHT = "min(28rem, var(--radix-dropdown-menu-content-available-height, 28rem))";

export function NotificationBell() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  // Only ever surfaced as a small, non-blocking note inside the dropdown —
  // a background poll failing must never swap out the whole bell (or, far
  // worse, the whole portal) for an error screen. Whatever was last
  // successfully loaded stays on screen either way.
  const [hasError, setHasError] = useState(false);
  const requestIdRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);

  function refresh() {
    const requestId = ++requestIdRef.current;
    notificationsService
      .list({ pageSize: 8 })
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setItems(res.items);
        setUnreadCount(res.unreadCount);
        setHasError(false);
        hasLoadedOnceRef.current = true;
      })
      .catch((err) => {
        console.error("Failed to load notifications", err);
        if (requestId !== requestIdRef.current) return;
        // Deliberately do not clear `items`/`unreadCount` here — the next
        // 45s poll (or the next mark-read sync event) will try again, and
        // in the meantime the last known-good state stays visible.
        setHasError(true);
      });
  }

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, POLL_INTERVAL_MS);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
    return () => {
      clearInterval(interval);
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
    };
  }, []);

  if (!session) return null;

  async function handleSelect(notification: Notification) {
    const wasUnread = !notification.readAt;
    if (wasUnread) {
      await notificationsService.markRead(notification.id);
      refresh();
    }
    const destination = await resolveNotificationRoute(session!.role, notification);
    if (destination) {
      navigate(destination);
      return;
    }
    // Nothing to navigate to for this one (see resolveNotificationRoute's
    // own comment for exactly which types/roles this applies to) — the
    // dropdown closes either way on selection, so this is the only signal
    // the click actually did something rather than silently failing.
    toast.message(wasUnread ? "Marked as read" : "No further details to open for this notification");
  }

  async function handleMarkAllRead() {
    await notificationsService.markAllRead();
    refresh();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="relative text-muted-foreground" aria-label="Notifications">
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-fuchsia px-1 text-[10px] font-semibold text-white">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="flex w-80 max-w-[calc(100vw-2rem)] flex-col p-0"
        style={{ maxHeight: DROPDOWN_MAX_HEIGHT }}
      >
        <div className="flex shrink-0 items-center justify-between px-2.5 py-2">
          <DropdownMenuLabel className="p-0">Notifications</DropdownMenuLabel>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              className="flex cursor-pointer items-center gap-1 text-xs text-accent-violet hover:underline"
            >
              <CheckCheck className="h-3 w-3" />
              Mark all read
            </button>
          )}
        </div>
        <DropdownMenuSeparator className="shrink-0" />

        {hasError && hasLoadedOnceRef.current && (
          <p className="shrink-0 px-2.5 py-1.5 text-[11px] text-muted-foreground">
            Couldn't refresh just now — showing the last notifications loaded.
          </p>
        )}

        {/* The one scrolling region — header/footer above and below stay
            pinned in view regardless of how many notifications there are.
            `min-h-0` is required for a flex child to actually shrink and
            scroll instead of forcing its flex parent to grow past
            `DROPDOWN_MAX_HEIGHT`. */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1">
          {hasError && items.length === 0 && !hasLoadedOnceRef.current ? (
            // Never successfully loaded at all — distinct from "confirmed
            // zero notifications," which uses the plain message below.
            <div className="flex flex-col items-center gap-2 px-2.5 py-4 text-center">
              <p className="text-sm text-muted-foreground">Couldn't load notifications.</p>
              <button
                type="button"
                onClick={() => refresh()}
                className="text-xs text-accent-violet hover:underline"
              >
                Retry
              </button>
            </div>
          ) : items.length === 0 ? (
            <p className="px-2.5 py-4 text-center text-sm text-muted-foreground">No notifications yet.</p>
          ) : (
            items.map((n) => (
              <DropdownMenuItem
                key={n.id}
                onSelect={() => void handleSelect(n)}
                className="flex flex-col items-start gap-0.5"
              >
                <div className="flex w-full min-w-0 items-center gap-2">
                  {!n.readAt && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-fuchsia" />}
                  <span
                    className={`min-w-0 flex-1 break-words ${n.readAt ? "text-sm text-muted-foreground" : "text-sm font-medium"}`}
                  >
                    {n.title}
                  </span>
                </div>
                {n.body && <span className="w-full break-words pl-3.5 text-xs text-muted-foreground">{n.body}</span>}
                <span className="pl-3.5 text-[11px] text-muted-foreground">{formatDate(n.createdAt)}</span>
              </DropdownMenuItem>
            ))
          )}
        </div>

        <DropdownMenuSeparator className="shrink-0" />
        <DropdownMenuItem
          onSelect={() => navigate(APP_ROUTES.notifications)}
          className="shrink-0 justify-center text-xs"
        >
          View all notifications
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
