import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import BrandOverviewPage from "./brand-overview-page";
import { brandCampaignsService } from "@/services/brand-campaigns.service";
import { notificationsService } from "@/services/notifications.service";
import type { BrandDashboardStats } from "@/types/campaign-management";
import type { Notification } from "@/types/notification";

vi.mock("@/services/brand-campaigns.service", () => ({
  brandCampaignsService: { dashboard: vi.fn() },
}));

vi.mock("@/services/notifications.service", () => ({
  notificationsService: { list: vi.fn() },
}));

const mockedCampaigns = vi.mocked(brandCampaignsService);
const mockedNotifications = vi.mocked(notificationsService);

function statsFixture(overrides: Partial<BrandDashboardStats> = {}): BrandDashboardStats {
  return {
    totalCampaigns: 1,
    activeCampaigns: 0,
    completedCampaigns: 0,
    participatingCreators: 0,
    submissionsAwaitingReview: 0,
    approvedSubmissions: 0,
    rejectedSubmissions: 0,
    totalDeliverables: 0,
    draftCampaigns: 0,
    changesRequestedCampaigns: 0,
    pendingReviewCampaigns: 0,
    recentCampaigns: [],
    ...overrides,
  };
}

function notification(overrides: Partial<Notification> = {}): Notification {
  return {
    id: "notif-1",
    userId: "user-1",
    type: "SUBMISSION_CREATED",
    title: "New submission",
    body: null,
    targetType: null,
    targetId: null,
    readAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <BrandOverviewPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedCampaigns.dashboard.mockReset();
  mockedNotifications.list.mockReset().mockResolvedValue({
    items: [],
    page: 1,
    pageSize: 5,
    total: 0,
    totalPages: 1,
    unreadCount: 0,
  });
});

describe("BrandOverviewPage: successful load", () => {
  it("renders the dashboard stat tiles once the request resolves", async () => {
    mockedCampaigns.dashboard.mockResolvedValueOnce({
      stats: statsFixture({ totalCampaigns: 5, activeCampaigns: 3 }),
    });

    renderPage();

    expect(await screen.findByText("Total campaigns")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.getByText("Active campaigns")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
  });

  it("keeps the existing create-campaign and view-campaigns navigation links intact", async () => {
    mockedCampaigns.dashboard.mockResolvedValueOnce({ stats: statsFixture() });

    renderPage();

    await screen.findByText("Total campaigns");
    expect(screen.getByRole("link", { name: /create campaign/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /view campaigns/i })).toBeInTheDocument();
  });
});

describe("BrandOverviewPage: reliability (dashboard loading/error/retry)", () => {
  it("shows an error state with a Retry action when the initial dashboard load fails, never stuck loading", async () => {
    mockedCampaigns.dashboard.mockRejectedValueOnce(new Error("network down"));

    renderPage();

    expect(await screen.findByText("Couldn't load your overview")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText("Total campaigns")).not.toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("never leaves a stuck skeleton/spinner once the failed dashboard load settles", async () => {
    mockedCampaigns.dashboard.mockRejectedValueOnce(new Error("network down"));

    renderPage();

    await screen.findByText("Couldn't load your overview");
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });

  it("retry re-calls the dashboard request and restores the normal dashboard on success", async () => {
    const user = userEvent.setup();
    mockedCampaigns.dashboard.mockRejectedValueOnce(new Error("network down"));
    renderPage();
    await screen.findByText("Couldn't load your overview");

    mockedCampaigns.dashboard.mockResolvedValueOnce({
      stats: statsFixture({ totalCampaigns: 7 }),
    });
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Total campaigns")).toBeInTheDocument());
    expect(screen.getByText("7")).toBeInTheDocument();
    expect(mockedCampaigns.dashboard).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedCampaigns.dashboard.mockRejectedValueOnce(new Error("first failure"));
    renderPage();
    await screen.findByText("Couldn't load your overview");

    mockedCampaigns.dashboard.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedCampaigns.dashboard).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load your overview")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });

  it("disables the retry button while a retry is pending, so a duplicate click never issues a second concurrent request", async () => {
    const user = userEvent.setup();
    mockedCampaigns.dashboard.mockRejectedValueOnce(new Error("down"));
    renderPage();
    await screen.findByText("Couldn't load your overview");

    mockedCampaigns.dashboard.mockReturnValueOnce(new Promise(() => {}));
    const retryButton = screen.getByRole("button", { name: /retry/i });
    await user.click(retryButton);
    await waitFor(() => expect(retryButton).toBeDisabled());

    await user.click(retryButton);

    expect(mockedCampaigns.dashboard).toHaveBeenCalledTimes(2);
  });
});

describe("BrandOverviewPage: notifications independence", () => {
  it("loads recent activity independently once the dashboard succeeds", async () => {
    mockedCampaigns.dashboard.mockResolvedValueOnce({ stats: statsFixture() });
    mockedNotifications.list.mockReset().mockResolvedValueOnce({
      items: [notification({ title: "Submission reviewed" })],
      page: 1,
      pageSize: 5,
      total: 1,
      totalPages: 1,
      unreadCount: 1,
    });

    renderPage();

    await screen.findByText("Total campaigns");
    expect(await screen.findByText("Submission reviewed")).toBeInTheDocument();
  });

  it("a notifications failure does not replace a successfully loaded dashboard with a full-page error", async () => {
    mockedCampaigns.dashboard.mockResolvedValueOnce({ stats: statsFixture({ totalCampaigns: 4 }) });
    mockedNotifications.list.mockReset().mockRejectedValueOnce(new Error("notifications down"));

    renderPage();

    expect(await screen.findByText("Total campaigns")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load your overview")).not.toBeInTheDocument();
    // Existing fallback behavior: a failed notifications fetch renders the empty state, not an error.
    expect(await screen.findByText("No activity yet")).toBeInTheDocument();
  });

  it("a dashboard failure does not block or alter the independent notifications request", async () => {
    mockedCampaigns.dashboard.mockRejectedValueOnce(new Error("dashboard down"));
    mockedNotifications.list.mockReset().mockResolvedValueOnce({
      items: [notification({ title: "Still arrives" })],
      page: 1,
      pageSize: 5,
      total: 1,
      totalPages: 1,
      unreadCount: 1,
    });

    renderPage();

    await screen.findByText("Couldn't load your overview");
    // The notifications call was made independently of the failed dashboard call.
    await waitFor(() => expect(mockedNotifications.list).toHaveBeenCalledTimes(1));
  });
});
