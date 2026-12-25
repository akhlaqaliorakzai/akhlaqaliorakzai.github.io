import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider } from "@/app/providers/auth-provider";
import NotificationsPage from "./notifications-page";
import { authService } from "@/services/auth.service";
import { NOTIFICATIONS_CHANGED_EVENT, notificationsService } from "@/services/notifications.service";
import { creatorCampaignsService } from "@/services/creator-campaigns.service";
import type { Session } from "@/types";
import type { Notification, NotificationListResult } from "@/types/notification";

vi.mock("@/services/auth.service", () => ({
  authService: { me: vi.fn(), login: vi.fn(), register: vi.fn(), logout: vi.fn() },
}));
vi.mock("@/services/notifications.service", async () => {
  const actual = await vi.importActual<typeof import("@/services/notifications.service")>("@/services/notifications.service");
  return {
    ...actual,
    notificationsService: { list: vi.fn(), markRead: vi.fn(), markAllRead: vi.fn() },
  };
});
vi.mock("@/services/creator-campaigns.service", () => ({
  creatorCampaignsService: { getSubmission: vi.fn() },
}));

const mockedAuth = vi.mocked(authService);
const mockedNotifications = vi.mocked(notificationsService);
const mockedCreatorCampaigns = vi.mocked(creatorCampaignsService);

const SESSION: Session = { id: "creator-1", email: "creator@example.com", role: "creator", name: "Jordan Lee", onboardingComplete: true, hasPassword: true };

function notification(overrides: Partial<Notification> = {}): Notification {
  return {
    id: "notif-1",
    userId: "creator-1",
    type: "SUBMISSION_REVIEWED",
    title: "Your submission was approved",
    body: "Launch Campaign — Post a thread",
    targetType: "Submission",
    targetId: "sub-1",
    readAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function result(overrides: Partial<NotificationListResult> = {}): NotificationListResult {
  return { items: [], page: 1, pageSize: 20, total: 0, totalPages: 1, unreadCount: 0, ...overrides };
}

function renderPage() {
  mockedAuth.me.mockResolvedValueOnce(SESSION);
  return render(
    <MemoryRouter>
      <AuthProvider>
        <NotificationsPage />
        <Toaster />
      </AuthProvider>
    </MemoryRouter>,
  );
}

function renderPageAsRole(session: Session, destinationPath: string, destinationLabel: string) {
  mockedAuth.me.mockResolvedValueOnce(session);
  return render(
    <MemoryRouter initialEntries={["/app/notifications"]}>
      <AuthProvider>
        <Routes>
          <Route
            path="/app/notifications"
            element={
              <>
                <NotificationsPage />
                <Toaster />
              </>
            }
          />
          <Route path={destinationPath} element={<p>{destinationLabel}</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedAuth.me.mockReset();
  mockedNotifications.list.mockReset();
  mockedNotifications.markRead.mockReset();
  mockedNotifications.markAllRead.mockReset();
  mockedCreatorCampaigns.getSubmission.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("NotificationsPage: successful loading, empty state, pagination unchanged", () => {
  it("renders notifications on success", async () => {
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [notification()], unreadCount: 1 }));
    renderPage();
    expect(await screen.findByText("Your submission was approved")).toBeInTheDocument();
  });

  it("shows the genuine empty state when there are really zero notifications", async () => {
    mockedNotifications.list.mockResolvedValueOnce(result());
    renderPage();
    expect(await screen.findByText("No notifications yet")).toBeInTheDocument();
  });

  it("pagination still works and requests the new page", async () => {
    const user = userEvent.setup();
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [notification()], page: 1, totalPages: 2 }));
    renderPage();
    await screen.findByText("Your submission was approved");

    mockedNotifications.list.mockResolvedValueOnce(
      result({ items: [notification({ id: "notif-2", title: "Page 2 item" })], page: 2, totalPages: 2 }),
    );
    await user.click(screen.getByRole("button", { name: /next/i }));

    await waitFor(() => expect(mockedNotifications.list).toHaveBeenCalledWith({ page: 2, pageSize: 20 }));
    expect(await screen.findByText("Page 2 item")).toBeInTheDocument();
  });

  it("mark-all-read still works", async () => {
    const user = userEvent.setup();
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [notification()], unreadCount: 1 }));
    mockedNotifications.markAllRead.mockResolvedValueOnce({ ok: true });
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [notification({ readAt: "2026-01-02T00:00:00.000Z" })], unreadCount: 0 }));

    renderPage();
    await user.click(await screen.findByRole("button", { name: /mark all read/i }));

    await waitFor(() => expect(mockedNotifications.markAllRead).toHaveBeenCalledTimes(1));
  });
});

describe("NotificationsPage: reliability (loading/error/retry)", () => {
  it("shows an error state with Retry when the initial load fails, distinct from the empty state", async () => {
    mockedNotifications.list.mockRejectedValueOnce(new Error("boom"));
    renderPage();

    expect(await screen.findByText("Couldn't load your notifications")).toBeInTheDocument();
    expect(screen.queryByText("No notifications yet")).not.toBeInTheDocument();
    expect(screen.queryByText(/boom/i)).not.toBeInTheDocument();
  });

  it("retry re-fetches and restores the normal page on success", async () => {
    const user = userEvent.setup();
    mockedNotifications.list.mockRejectedValueOnce(new Error("boom"));
    renderPage();
    await screen.findByText("Couldn't load your notifications");

    mockedNotifications.list.mockResolvedValueOnce(result({ items: [notification()], unreadCount: 1 }));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Your submission was approved")).toBeInTheDocument());
    expect(mockedNotifications.list).toHaveBeenCalledTimes(2);
  });

  it("a page-change failure after a successful initial load shows a toast and keeps the current page visible, not a full error screen", async () => {
    const user = userEvent.setup();
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [notification()], page: 1, totalPages: 2 }));
    renderPage();
    await screen.findByText("Your submission was approved");

    mockedNotifications.list.mockRejectedValueOnce(new Error("page 2 failed"));
    await user.click(screen.getByRole("button", { name: /next/i }));

    await waitFor(() => expect(screen.getByText(/couldn't load that page/i)).toBeInTheDocument());
    // The already-rendered page-1 content must still be visible.
    expect(screen.getByText("Your submission was approved")).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load your notifications")).not.toBeInTheDocument();
  });

  it("repeated initial-load failures keep showing the retry-able error state, never a stuck skeleton", async () => {
    const user = userEvent.setup();
    mockedNotifications.list.mockRejectedValueOnce(new Error("first"));
    renderPage();
    await screen.findByText("Couldn't load your notifications");

    mockedNotifications.list.mockRejectedValueOnce(new Error("second"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedNotifications.list).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load your notifications")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });
});

describe("NotificationsPage: mark-read and notification deep links", () => {
  it("mark-read still works when selecting an unread notification", async () => {
    const user = userEvent.setup();
    mockedNotifications.list.mockResolvedValueOnce(
      result({ items: [notification({ targetType: null, targetId: null })], unreadCount: 1 }),
    );
    mockedNotifications.markRead.mockResolvedValueOnce({ notification: notification({ readAt: "2026-01-02T00:00:00.000Z" }) });
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [notification({ readAt: "2026-01-02T00:00:00.000Z" })], unreadCount: 0 }));

    renderPage();
    await user.click(await screen.findByText("Your submission was approved"));

    await waitFor(() => expect(mockedNotifications.markRead).toHaveBeenCalledWith("notif-1"));
  });

  it("navigates to the campaign detail route for Campaign-type notifications (regression)", async () => {
    const user = userEvent.setup();
    mockedNotifications.list.mockResolvedValueOnce(
      result({ items: [notification({ targetType: "Campaign", targetId: "camp-1" })], unreadCount: 1 }),
    );
    mockedNotifications.markRead.mockResolvedValueOnce({ notification: notification() });
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [], unreadCount: 0 }));

    renderPageAsRole(SESSION, "/app/creator/campaigns/camp-1", "Campaign detail page");
    await user.click(await screen.findByText("Your submission was approved"));

    expect(await screen.findByText("Campaign detail page")).toBeInTheDocument();
  });

  it("navigates an Admin to the invoice detail route for Invoice-type notifications", async () => {
    const adminSession: Session = { id: "admin-1", email: "admin@example.com", role: "admin", name: "Admin User", onboardingComplete: true, hasPassword: true };
    const user = userEvent.setup();
    mockedNotifications.list.mockResolvedValueOnce(
      result({
        items: [notification({ type: "PAYMENT_STATUS_CHANGED", title: "Invoice issued", targetType: "Invoice", targetId: "inv-1" })],
        unreadCount: 1,
      }),
    );
    mockedNotifications.markRead.mockResolvedValueOnce({ notification: notification() });
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [], unreadCount: 0 }));

    renderPageAsRole(adminSession, "/app/admin/billing/inv-1", "Invoice detail page");
    await user.click(await screen.findByText("Invoice issued"));

    expect(await screen.findByText("Invoice detail page")).toBeInTheDocument();
  });

  it("marks a legacy PaymentSubmission-type notification as read but never navigates, and tells the user so", async () => {
    const user = userEvent.setup();
    mockedNotifications.list.mockResolvedValueOnce(
      result({
        items: [notification({ title: "Payment proof submitted", targetType: "PaymentSubmission", targetId: "sub-9" })],
        unreadCount: 1,
      }),
    );
    mockedNotifications.markRead.mockResolvedValueOnce({ notification: notification() });
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [], unreadCount: 0 }));

    renderPageAsRole(SESSION, "/app/creator/campaigns/camp-1", "Campaign detail page");
    await user.click(await screen.findByText("Payment proof submitted"));

    await waitFor(() => expect(mockedNotifications.markRead).toHaveBeenCalledWith("notif-1"));
    expect(screen.queryByText("Campaign detail page")).not.toBeInTheDocument();
    expect(await screen.findByText("Marked as read")).toBeInTheDocument();
  });

  it("a Submission-type notification now resolves, via the existing own-submission lookup, to that submission's campaign detail page", async () => {
    const user = userEvent.setup();
    mockedCreatorCampaigns.getSubmission.mockResolvedValueOnce({
      submission: { campaignId: "camp-9" },
    } as Awaited<ReturnType<typeof creatorCampaignsService.getSubmission>>);
    mockedNotifications.list.mockResolvedValueOnce(
      result({ items: [notification({ targetType: "Submission", targetId: "sub-9" })], unreadCount: 1 }),
    );
    mockedNotifications.markRead.mockResolvedValueOnce({ notification: notification() });
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [], unreadCount: 0 }));

    renderPageAsRole(SESSION, "/app/creator/campaigns/camp-9", "Campaign detail page");
    await user.click(await screen.findByText("Your submission was approved"));

    expect(await screen.findByText("Campaign detail page")).toBeInTheDocument();
  });

  it("an Admin's Submission-type notification falls back to the Admin Submissions page", async () => {
    const adminSession: Session = { id: "admin-1", email: "admin@example.com", role: "admin", name: "Admin User", onboardingComplete: true, hasPassword: true };
    const user = userEvent.setup();
    mockedNotifications.list.mockResolvedValueOnce(
      result({ items: [notification({ title: "New submission awaiting review", targetType: "Submission", targetId: "sub-3" })], unreadCount: 1 }),
    );
    mockedNotifications.markRead.mockResolvedValueOnce({ notification: notification() });
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [], unreadCount: 0 }));

    renderPageAsRole(adminSession, "/app/admin/submissions", "Admin submissions page");
    await user.click(await screen.findByText("New submission awaiting review"));

    expect(await screen.findByText("Admin submissions page")).toBeInTheDocument();
    expect(mockedCreatorCampaigns.getSubmission).not.toHaveBeenCalled();
  });

  it("a Creator's own CampaignApplication notification resolves to the My Applications tab", async () => {
    const user = userEvent.setup();
    mockedNotifications.list.mockResolvedValueOnce(
      result({
        items: [notification({ title: "Your application was accepted", targetType: "CampaignApplication", targetId: "app-1", type: "APPLICATION_ACCEPTED" })],
        unreadCount: 1,
      }),
    );
    mockedNotifications.markRead.mockResolvedValueOnce({ notification: notification() });
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [], unreadCount: 0 }));

    renderPageAsRole(SESSION, "/app/creator/campaigns", "My Applications page");
    await user.click(await screen.findByText("Your application was accepted"));

    expect(await screen.findByText("My Applications page")).toBeInTheDocument();
  });

  it("a Creator's own Payment notification resolves to Earnings", async () => {
    const user = userEvent.setup();
    mockedNotifications.list.mockResolvedValueOnce(
      result({
        items: [notification({ title: "A new payment record was created for you", targetType: "Payment", targetId: "pay-1", type: "PAYMENT_RECORD_CREATED" })],
        unreadCount: 1,
      }),
    );
    mockedNotifications.markRead.mockResolvedValueOnce({ notification: notification() });
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [], unreadCount: 0 }));

    renderPageAsRole(SESSION, "/app/creator/earnings", "Earnings page");
    await user.click(await screen.findByText("A new payment record was created for you"));

    expect(await screen.findByText("Earnings page")).toBeInTheDocument();
  });
});

describe("NotificationsPage: background polling", () => {
  it("polls on a 45s interval and refreshes the currently viewed page without a toast", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [notification()], unreadCount: 1 }));
    renderPage();
    await screen.findByText("Your submission was approved");

    mockedNotifications.list.mockResolvedValueOnce(
      result({ items: [notification({ id: "notif-2", title: "Polled-in notification" })], unreadCount: 1 }),
    );
    await vi.advanceTimersByTimeAsync(45_000);

    expect(await screen.findByText("Polled-in notification")).toBeInTheDocument();
    expect(screen.queryByText(/couldn't load/i)).not.toBeInTheDocument();
  });

  it("a silent poll failure preserves the currently-loaded notifications, with no toast and no error page", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [notification()], unreadCount: 1 }));
    renderPage();
    await screen.findByText("Your submission was approved");

    mockedNotifications.list.mockRejectedValueOnce(new Error("poll failed"));
    await vi.advanceTimersByTimeAsync(45_000);

    expect(screen.getByText("Your submission was approved")).toBeInTheDocument();
    expect(screen.queryByText(/couldn't load that page/i)).not.toBeInTheDocument();
    expect(screen.queryByText("Couldn't load your notifications")).not.toBeInTheDocument();
  });

  it("stays in sync with the bell's mutations via the shared NOTIFICATIONS_CHANGED_EVENT, outside the 45s cadence", async () => {
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [notification()], unreadCount: 1 }));
    renderPage();
    await screen.findByText("Your submission was approved");

    mockedNotifications.list.mockResolvedValueOnce(
      result({ items: [notification({ readAt: "2026-01-02T00:00:00.000Z" })], unreadCount: 0 }),
    );
    window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));

    await waitFor(() => expect(mockedNotifications.list).toHaveBeenCalledTimes(2));
  });
});
