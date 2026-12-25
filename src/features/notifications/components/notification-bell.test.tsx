import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider } from "@/app/providers/auth-provider";
import { NotificationBell } from "./notification-bell";
import { authService } from "@/services/auth.service";
import { notificationsService } from "@/services/notifications.service";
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
  return { items: [], page: 1, pageSize: 8, total: 0, totalPages: 1, unreadCount: 0, ...overrides };
}

async function renderBell() {
  mockedAuth.me.mockResolvedValueOnce(SESSION);
  const utils = render(
    <MemoryRouter>
      <AuthProvider>
        <NotificationBell />
        <Toaster />
      </AuthProvider>
    </MemoryRouter>,
  );
  await waitFor(() => expect(screen.getByRole("button", { name: /notifications/i })).toBeInTheDocument());
  return utils;
}

async function renderBellAsRole(session: Session, initialPath: string, destinationPath: string, destinationLabel: string) {
  mockedAuth.me.mockResolvedValueOnce(session);
  const utils = render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <Routes>
          <Route path={initialPath} element={<NotificationBell />} />
          <Route path={destinationPath} element={<p>{destinationLabel}</p>} />
        </Routes>
        <Toaster />
      </AuthProvider>
    </MemoryRouter>,
  );
  await waitFor(() => expect(screen.getByRole("button", { name: /notifications/i })).toBeInTheDocument());
  return utils;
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

describe("NotificationBell: successful loading and existing behavior unchanged", () => {
  it("renders notifications and the unread badge on success", async () => {
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [notification()], unreadCount: 1 }));
    const user = userEvent.setup();
    await renderBell();

    expect(screen.getByText("1")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /notifications/i }));
    expect(await screen.findByText("Your submission was approved")).toBeInTheDocument();
  });

  it("shows the genuine empty state when there really are zero notifications", async () => {
    mockedNotifications.list.mockResolvedValueOnce(result());
    const user = userEvent.setup();
    await renderBell();
    await user.click(screen.getByRole("button", { name: /notifications/i }));
    expect(await screen.findByText("No notifications yet.")).toBeInTheDocument();
  });

  it("mark-read still works", async () => {
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [notification()], unreadCount: 1 }));
    mockedNotifications.markRead.mockResolvedValueOnce({ notification: notification({ readAt: "2026-01-02T00:00:00.000Z" }) });
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [notification({ readAt: "2026-01-02T00:00:00.000Z" })], unreadCount: 0 }));

    const user = userEvent.setup();
    await renderBell();
    await user.click(screen.getByRole("button", { name: /notifications/i }));
    await user.click(await screen.findByText("Your submission was approved"));

    await waitFor(() => expect(mockedNotifications.markRead).toHaveBeenCalledWith("notif-1"));
  });

  it("mark-all-read still works", async () => {
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [notification()], unreadCount: 1 }));
    mockedNotifications.markAllRead.mockResolvedValueOnce({ ok: true });
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [notification({ readAt: "2026-01-02T00:00:00.000Z" })], unreadCount: 0 }));

    const user = userEvent.setup();
    await renderBell();
    await user.click(screen.getByRole("button", { name: /notifications/i }));
    await user.click(await screen.findByText("Mark all read"));

    await waitFor(() => expect(mockedNotifications.markAllRead).toHaveBeenCalledTimes(1));
  });
});

describe("NotificationBell: notification deep links", () => {
  it("navigates to the campaign detail route for Campaign-type notifications (regression)", async () => {
    mockedNotifications.list.mockResolvedValueOnce(
      result({ items: [notification({ targetType: "Campaign", targetId: "camp-1" })], unreadCount: 1 }),
    );
    mockedNotifications.markRead.mockResolvedValueOnce({ notification: notification() });
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [], unreadCount: 0 }));
    const user = userEvent.setup();
    await renderBellAsRole(SESSION, "/app/creator/overview", "/app/creator/campaigns/camp-1", "Campaign detail page");

    await user.click(screen.getByRole("button", { name: /notifications/i }));
    await user.click(await screen.findByText("Your submission was approved"));

    expect(await screen.findByText("Campaign detail page")).toBeInTheDocument();
  });

  it("navigates a Brand to the invoice detail route for Invoice-type notifications", async () => {
    const brandSession: Session = { id: "brand-1", email: "brand@example.com", role: "brand", name: "Acme Co", onboardingComplete: true, hasPassword: true };
    mockedNotifications.list.mockResolvedValueOnce(
      result({
        items: [notification({ type: "PAYMENT_STATUS_CHANGED", title: "Invoice issued", targetType: "Invoice", targetId: "inv-1" })],
        unreadCount: 1,
      }),
    );
    mockedNotifications.markRead.mockResolvedValueOnce({ notification: notification() });
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [], unreadCount: 0 }));
    const user = userEvent.setup();
    await renderBellAsRole(brandSession, "/app/brand/overview", "/app/brand/billing/inv-1", "Invoice detail page");

    await user.click(screen.getByRole("button", { name: /notifications/i }));
    await user.click(await screen.findByText("Invoice issued"));

    expect(await screen.findByText("Invoice detail page")).toBeInTheDocument();
  });

  it("marks a legacy PaymentSubmission-type notification as read but never navigates (pre-fix rows have no resolvable invoice id on them)", async () => {
    mockedNotifications.list.mockResolvedValueOnce(
      result({
        items: [notification({ title: "Payment proof submitted", targetType: "PaymentSubmission", targetId: "sub-9" })],
        unreadCount: 1,
      }),
    );
    mockedNotifications.markRead.mockResolvedValueOnce({ notification: notification() });
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [], unreadCount: 0 }));
    const user = userEvent.setup();
    await renderBellAsRole(SESSION, "/app/creator/overview", "/app/creator/campaigns/camp-1", "Campaign detail page");

    await user.click(screen.getByRole("button", { name: /notifications/i }));
    await user.click(await screen.findByText("Payment proof submitted"));

    await waitFor(() => expect(mockedNotifications.markRead).toHaveBeenCalledWith("notif-1"));
    expect(screen.queryByText("Campaign detail page")).not.toBeInTheDocument();
    expect(await screen.findByText("Marked as read")).toBeInTheDocument();
  });

  it("creator: a Submission-type notification now resolves — via the existing own-submission lookup — to that submission's campaign detail page", async () => {
    mockedCreatorCampaigns.getSubmission.mockResolvedValueOnce({
      submission: { campaignId: "camp-7" },
    } as Awaited<ReturnType<typeof creatorCampaignsService.getSubmission>>);
    mockedNotifications.list.mockResolvedValueOnce(
      result({ items: [notification({ targetType: "Submission", targetId: "sub-7" })], unreadCount: 1 }),
    );
    mockedNotifications.markRead.mockResolvedValueOnce({ notification: notification() });
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [], unreadCount: 0 }));
    const user = userEvent.setup();
    await renderBellAsRole(SESSION, "/app/creator/overview", "/app/creator/campaigns/camp-7", "Campaign detail page");

    await user.click(screen.getByRole("button", { name: /notifications/i }));
    await user.click(await screen.findByText("Your submission was approved"));

    expect(await screen.findByText("Campaign detail page")).toBeInTheDocument();
  });

  it("admin: a Submission-type notification falls back to the admin Submissions page", async () => {
    const adminSession: Session = { id: "admin-1", email: "admin@example.com", role: "admin", name: "Admin User", onboardingComplete: true, hasPassword: true };
    mockedNotifications.list.mockResolvedValueOnce(
      result({ items: [notification({ title: "New submission awaiting review", targetType: "Submission", targetId: "sub-3" })], unreadCount: 1 }),
    );
    mockedNotifications.markRead.mockResolvedValueOnce({ notification: notification() });
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [], unreadCount: 0 }));
    const user = userEvent.setup();
    await renderBellAsRole(adminSession, "/app/admin/overview", "/app/admin/submissions", "Admin submissions page");

    await user.click(screen.getByRole("button", { name: /notifications/i }));
    await user.click(await screen.findByText("New submission awaiting review"));

    expect(await screen.findByText("Admin submissions page")).toBeInTheDocument();
    expect(mockedCreatorCampaigns.getSubmission).not.toHaveBeenCalled();
  });

  it("already-read notification with no destination gets a distinct, non-misleading toast", async () => {
    mockedNotifications.list.mockResolvedValueOnce(
      result({
        items: [
          notification({
            title: "Payment proof submitted",
            targetType: "PaymentSubmission",
            targetId: "sub-9",
            readAt: "2026-01-02T00:00:00.000Z",
          }),
        ],
        unreadCount: 0,
      }),
    );
    const user = userEvent.setup();
    await renderBell();

    await user.click(screen.getByRole("button", { name: /notifications/i }));
    await user.click(await screen.findByText("Payment proof submitted"));

    expect(mockedNotifications.markRead).not.toHaveBeenCalled();
    expect(await screen.findByText("No further details to open for this notification")).toBeInTheDocument();
  });
});

describe("NotificationBell: every supported notification type renders safely", () => {
  // Mirrors the full `NotificationType` union in `src/types/notification.ts`
  // byte-for-byte. The bell never branches rendering on `type` itself (only
  // on `targetType`, covered separately above) — this guards against a
  // future type being added to the union without a matching backend event
  // ever reaching the frontend untested, and would fail loudly if rendering
  // ever became type-dependent and someone forgot a case.
  const ALL_NOTIFICATION_TYPES: Notification["type"][] = [
    "CAMPAIGN_SUBMITTED_FOR_REVIEW",
    "CAMPAIGN_REVIEWED",
    "SUBMISSION_CREATED",
    "SUBMISSION_REVIEWED",
    "INVOICE_ISSUED",
    "INVOICE_VOIDED",
    "PAYMENT_SUBMISSION_CREATED",
    "PAYMENT_VERIFIED",
    "PAYMENT_REJECTED",
    "APPLICATION_ACCEPTED",
    "APPLICATION_REJECTED",
    "PAYMENT_RECORD_CREATED",
    "PAYMENT_STATUS_CHANGED",
    "SOCIAL_METRICS_APPROVED",
    "SOCIAL_METRICS_REJECTED",
    "SUBMISSION_FORWARDED_TO_BRAND",
  ];

  it.each(ALL_NOTIFICATION_TYPES)("renders a %s notification's title without crashing", async (type) => {
    mockedNotifications.list.mockResolvedValueOnce(
      result({ items: [notification({ type, title: `Title for ${type}` })], unreadCount: 1 }),
    );
    const user = userEvent.setup();
    await renderBell();
    await user.click(screen.getByRole("button", { name: /notifications/i }));

    expect(await screen.findByText(`Title for ${type}`)).toBeInTheDocument();
  });

  it("renders the four Phase 3 event categories' new type values specifically", async () => {
    mockedNotifications.list.mockResolvedValueOnce(
      result({
        items: [
          notification({ id: "n1", type: "APPLICATION_ACCEPTED", title: "Application accepted" }),
          notification({ id: "n2", type: "PAYMENT_RECORD_CREATED", title: "New payment recorded" }),
          notification({ id: "n3", type: "SOCIAL_METRICS_APPROVED", title: "Statistics approved" }),
          notification({ id: "n4", type: "SUBMISSION_FORWARDED_TO_BRAND", title: "Forwarded to brand" }),
        ],
        unreadCount: 4,
      }),
    );
    const user = userEvent.setup();
    await renderBell();
    await user.click(screen.getByRole("button", { name: /notifications/i }));

    expect(await screen.findByText("Application accepted")).toBeInTheDocument();
    expect(screen.getByText("New payment recorded")).toBeInTheDocument();
    expect(screen.getByText("Statistics approved")).toBeInTheDocument();
    expect(screen.getByText("Forwarded to brand")).toBeInTheDocument();
  });
});

describe("NotificationBell: reliability (polling failures)", () => {
  it("distinguishes a failed-and-never-loaded state from genuine zero notifications, with a lightweight retry", async () => {
    mockedNotifications.list.mockRejectedValueOnce(new Error("network down"));
    const user = userEvent.setup();
    await renderBell();
    await user.click(screen.getByRole("button", { name: /notifications/i }));

    expect(await screen.findByText("Couldn't load notifications.")).toBeInTheDocument();
    expect(screen.queryByText("No notifications yet.")).not.toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();

    mockedNotifications.list.mockResolvedValueOnce(result({ items: [notification()], unreadCount: 1 }));
    await user.click(screen.getByText("Retry"));
    expect(await screen.findByText("Your submission was approved")).toBeInTheDocument();
  });

  it("a later polling failure keeps the last-known notifications and badge visible, with a small inline notice — never a full error screen", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mockedNotifications.list.mockResolvedValueOnce(result({ items: [notification()], unreadCount: 1 }));
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await renderBell();

    // Still showing the real badge from the first successful poll.
    expect(screen.getByText("1")).toBeInTheDocument();

    mockedNotifications.list.mockRejectedValueOnce(new Error("poll failed"));
    await vi.advanceTimersByTimeAsync(45_000);

    // The bell itself never disappears or gets replaced by an error screen;
    // the previously-loaded unread count is still shown.
    expect(screen.getByRole("button", { name: /notifications/i })).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /notifications/i }));
    expect(await screen.findByText(/couldn't refresh just now/i)).toBeInTheDocument();
    expect(screen.getByText("Your submission was approved")).toBeInTheDocument();
  });
});
