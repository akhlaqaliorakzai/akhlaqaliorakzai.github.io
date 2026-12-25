import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import AdminOverviewPage from "./admin-overview-page";
import { adminCampaignsService } from "@/services/admin-campaigns.service";
import type { AdminDashboardStats } from "@/types/campaign-management";

function statsFixture(overrides: Partial<AdminDashboardStats> = {}): AdminDashboardStats {
  return {
    totalCampaigns: 1,
    activeCampaigns: 0,
    draftCampaigns: 0,
    completedCampaigns: 0,
    pendingApplications: 0,
    pendingSubmissions: 0,
    submissionsAwaitingBrandReview: 0,
    activeParticipants: 0,
    ...overrides,
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <AdminOverviewPage />
    </MemoryRouter>,
  );
}

vi.mock("@/services/admin-campaigns.service", () => ({
  adminCampaignsService: { dashboard: vi.fn() },
}));

const mockedCampaigns = vi.mocked(adminCampaignsService);

beforeEach(() => {
  mockedCampaigns.dashboard.mockReset();
});

describe("AdminOverviewPage: successful load", () => {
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
});

describe("AdminOverviewPage: reliability (loading/error/retry)", () => {
  it("shows an error state with a Retry action when the initial load fails, never stuck loading", async () => {
    mockedCampaigns.dashboard.mockRejectedValueOnce(new Error("network down"));

    renderPage();

    expect(await screen.findByText("Couldn't load the overview")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText("Total campaigns")).not.toBeInTheDocument();
    // Never a raw error message or stack trace.
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("retry re-calls the dashboard request and restores the normal dashboard on success", async () => {
    const user = userEvent.setup();
    mockedCampaigns.dashboard.mockRejectedValueOnce(new Error("network down"));
    renderPage();
    await screen.findByText("Couldn't load the overview");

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
    await screen.findByText("Couldn't load the overview");

    mockedCampaigns.dashboard.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedCampaigns.dashboard).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load the overview")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("never leaves an unhandled rejection or permanent spinner after a failed load settles", async () => {
    mockedCampaigns.dashboard.mockRejectedValueOnce(new Error("network down"));

    renderPage();

    await screen.findByText("Couldn't load the overview");
    // The error state replaces the loading spinner entirely — no spinner markup remains.
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });
});
