import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import CreatorOverviewPage from "./creator-overview-page";
import { creatorCampaignsService } from "@/services/creator-campaigns.service";
import type { CreatorDashboardStats } from "@/types/campaign-management";

function statsFixture(overrides: Partial<CreatorDashboardStats> = {}): CreatorDashboardStats {
  return {
    availableCampaigns: 1,
    pendingApplications: 0,
    acceptedCampaigns: 0,
    awaitingAdminReview: 0,
    withBrandForReview: 0,
    approvedSubmissions: 0,
    changesRequested: 0,
    ...overrides,
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <CreatorOverviewPage />
    </MemoryRouter>,
  );
}

vi.mock("@/services/creator-campaigns.service", () => ({
  creatorCampaignsService: { dashboard: vi.fn() },
}));

const mockedCampaigns = vi.mocked(creatorCampaignsService);

beforeEach(() => {
  mockedCampaigns.dashboard.mockReset();
});

describe("CreatorOverviewPage: split review-stage stats", () => {
  it("renders 'Awaiting admin review' and 'With brand for review' as two independent tiles", async () => {
    const stats: CreatorDashboardStats = {
      availableCampaigns: 3,
      pendingApplications: 1,
      acceptedCampaigns: 9,
      awaitingAdminReview: 4,
      withBrandForReview: 6,
      approvedSubmissions: 5,
      changesRequested: 1,
    };
    mockedCampaigns.dashboard.mockResolvedValue({ stats });

    renderPage();

    expect(await screen.findByText("Awaiting admin review")).toBeInTheDocument();
    expect(screen.getByText("With brand for review")).toBeInTheDocument();
    // The two counts must render independently, never combined into one tile.
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getByText("6")).toBeInTheDocument();
    expect(screen.queryByText("Pending reviews")).not.toBeInTheDocument();
  });

  it("renders the appliability-aware available-campaigns count as-is from the API", async () => {
    const stats: CreatorDashboardStats = {
      availableCampaigns: 7,
      pendingApplications: 0,
      acceptedCampaigns: 0,
      awaitingAdminReview: 0,
      withBrandForReview: 0,
      approvedSubmissions: 0,
      changesRequested: 0,
    };
    mockedCampaigns.dashboard.mockResolvedValue({ stats });

    renderPage();

    await screen.findByText("Available campaigns");
    expect(screen.getByText("7")).toBeInTheDocument();
  });
});

describe("CreatorOverviewPage: per-stat tile destinations", () => {
  it("links Available campaigns to the Campaigns page (Discover, the default tab)", async () => {
    mockedCampaigns.dashboard.mockResolvedValueOnce({ stats: statsFixture({ availableCampaigns: 3 }) });
    renderPage();

    const link = (await screen.findByText("Available campaigns")).closest("a");
    expect(link).toHaveAttribute("href", "/app/creator/campaigns");
  });

  it("links Pending applications to the My Applications tab", async () => {
    mockedCampaigns.dashboard.mockResolvedValueOnce({ stats: statsFixture({ pendingApplications: 2 }) });
    renderPage();

    const link = (await screen.findByText("Pending applications")).closest("a");
    expect(link).toHaveAttribute("href", "/app/creator/campaigns?tab=applications");
  });

  it("links Accepted campaigns to the My Campaigns tab", async () => {
    mockedCampaigns.dashboard.mockResolvedValueOnce({ stats: statsFixture({ acceptedCampaigns: 5 }) });
    renderPage();

    const link = (await screen.findByText("Accepted campaigns")).closest("a");
    expect(link).toHaveAttribute("href", "/app/creator/campaigns?tab=mine");
  });

  it("renders the four submission-review-stage tiles as plain, non-interactive tiles (no existing destination surfaces them)", async () => {
    mockedCampaigns.dashboard.mockResolvedValueOnce({
      stats: statsFixture({ awaitingAdminReview: 1, withBrandForReview: 2, approvedSubmissions: 3, changesRequested: 4 }),
    });
    renderPage();

    for (const label of ["Awaiting admin review", "With brand for review", "Approved submissions", "Changes requested"]) {
      const tile = await screen.findByText(label);
      expect(tile.closest("a")).not.toBeInTheDocument();
    }
  });
});

describe("CreatorOverviewPage: reliability (loading/error/retry)", () => {
  it("shows an error state with a Retry action when the initial load fails, never stuck loading", async () => {
    mockedCampaigns.dashboard.mockRejectedValueOnce(new Error("network down"));
    renderPage();

    expect(await screen.findByText("Couldn't load your overview")).toBeInTheDocument();
    expect(screen.queryByText("Available campaigns")).not.toBeInTheDocument();
    // Never a raw error message or stack trace.
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("retry re-calls the dashboard request and restores the normal page on success", async () => {
    const user = userEvent.setup();
    mockedCampaigns.dashboard.mockRejectedValueOnce(new Error("network down"));
    renderPage();
    await screen.findByText("Couldn't load your overview");

    mockedCampaigns.dashboard.mockResolvedValueOnce({ stats: statsFixture({ availableCampaigns: 5 }) });
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Available campaigns")).toBeInTheDocument());
    expect(screen.getByText("5")).toBeInTheDocument();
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
  });
});
