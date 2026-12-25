import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { Toaster } from "sonner";
import { CreatorApplicationsTab } from "./creator-applications-tab";
import { creatorCampaignsService } from "@/services/creator-campaigns.service";
import type { CampaignApplication, CampaignApplicationStatus } from "@/types/campaign-management";

vi.mock("@/services/creator-campaigns.service", () => ({
  creatorCampaignsService: { myApplications: vi.fn(), withdrawApplication: vi.fn() },
}));

const mockedCampaigns = vi.mocked(creatorCampaignsService);

function application(status: CampaignApplicationStatus, overrides: Partial<CampaignApplication> = {}): CampaignApplication {
  return {
    id: "app-1",
    campaignId: "campaign-1",
    creatorProfileId: "creator-1",
    status,
    message: null,
    reviewedByUserId: null,
    reviewNote: null,
    reviewedAt: null,
    withdrawnAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    campaign: { id: "campaign-1", title: "Launch Campaign", slug: "launch-campaign" },
    ...overrides,
  };
}

function renderTab() {
  return render(
    <MemoryRouter>
      <CreatorApplicationsTab />
      <Toaster />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedCampaigns.myApplications.mockReset();
  mockedCampaigns.withdrawApplication.mockReset();
});

describe("CreatorApplicationsTab: loading", () => {
  it("shows a loading skeleton (not a blank page) before the request resolves", () => {
    mockedCampaigns.myApplications.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderTab();

    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
    expect(screen.queryByText("Launch Campaign")).not.toBeInTheDocument();
  });
});

describe("CreatorApplicationsTab: historical application statuses", () => {
  it("shows the empty state when there have never been any applications", async () => {
    mockedCampaigns.myApplications.mockResolvedValueOnce({ applications: [] });
    renderTab();

    expect(await screen.findByText("No applications yet")).toBeInTheDocument();
  });

  it("renders every historical status (pending, accepted, rejected, withdrawn) with its own badge", async () => {
    mockedCampaigns.myApplications.mockResolvedValueOnce({
      applications: [
        application("PENDING", { id: "a1", campaign: { id: "c1", title: "Pending Campaign", slug: "p" } }),
        application("ACCEPTED", { id: "a2", campaign: { id: "c2", title: "Accepted Campaign", slug: "a" } }),
        application("REJECTED", { id: "a3", campaign: { id: "c3", title: "Rejected Campaign", slug: "r" } }),
        application("WITHDRAWN", { id: "a4", campaign: { id: "c4", title: "Withdrawn Campaign", slug: "w" } }),
      ],
    });
    renderTab();

    await screen.findByText("Pending Campaign");
    expect(screen.getByText("Accepted Campaign")).toBeInTheDocument();
    expect(screen.getByText("Rejected Campaign")).toBeInTheDocument();
    expect(screen.getByText("Withdrawn Campaign")).toBeInTheDocument();
  });

  it("only offers Withdraw on a still-pending application, never on a decided or already-withdrawn one", async () => {
    mockedCampaigns.myApplications.mockResolvedValueOnce({
      applications: [
        application("PENDING", { id: "a1" }),
        application("ACCEPTED", { id: "a2", campaign: { id: "c2", title: "Accepted Campaign", slug: "a" } }),
        application("WITHDRAWN", { id: "a4", campaign: { id: "c4", title: "Withdrawn Campaign", slug: "w" } }),
      ],
    });
    renderTab();
    await screen.findByText("Launch Campaign");

    expect(screen.getAllByRole("button", { name: /withdraw/i })).toHaveLength(1);
  });
});

describe("CreatorApplicationsTab: withdrawing an application", () => {
  it("withdraws the application and refreshes the list", async () => {
    const user = userEvent.setup();
    mockedCampaigns.myApplications.mockResolvedValueOnce({ applications: [application("PENDING")] });
    mockedCampaigns.withdrawApplication.mockResolvedValueOnce({ ok: true });
    mockedCampaigns.myApplications.mockResolvedValueOnce({ applications: [application("WITHDRAWN")] });
    renderTab();
    await screen.findByText("Launch Campaign");

    await user.click(screen.getByRole("button", { name: /withdraw/i }));

    await waitFor(() => expect(mockedCampaigns.withdrawApplication).toHaveBeenCalledWith("app-1"));
    await waitFor(() => expect(mockedCampaigns.myApplications).toHaveBeenCalledTimes(2));
  });

  it("shows a toast and leaves the application listed when withdrawal fails", async () => {
    const user = userEvent.setup();
    mockedCampaigns.myApplications.mockResolvedValueOnce({ applications: [application("PENDING")] });
    mockedCampaigns.withdrawApplication.mockRejectedValueOnce(new Error("network down"));
    renderTab();
    await screen.findByText("Launch Campaign");

    await user.click(screen.getByRole("button", { name: /withdraw/i }));

    expect(await screen.findByText(/couldn't withdraw/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /withdraw/i })).toBeInTheDocument();
  });
});

describe("CreatorApplicationsTab: reliability (initial load error/retry)", () => {
  it("shows a retry-able error state, not a permanent skeleton, when the initial load fails", async () => {
    mockedCampaigns.myApplications.mockRejectedValueOnce(new Error("network down"));
    renderTab();

    expect(await screen.findByText("Couldn't load your applications")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("never leaves a stuck skeleton once the failed initial load settles", async () => {
    mockedCampaigns.myApplications.mockRejectedValueOnce(new Error("network down"));
    const { container } = renderTab();

    await screen.findByText("Couldn't load your applications");
    expect(container.querySelector(".animate-pulse")).not.toBeInTheDocument();
  });

  it("retry re-calls the request and restores the applications list on success", async () => {
    const user = userEvent.setup();
    mockedCampaigns.myApplications.mockRejectedValueOnce(new Error("down"));
    renderTab();
    await screen.findByText("Couldn't load your applications");

    mockedCampaigns.myApplications.mockResolvedValueOnce({ applications: [application("PENDING")] });
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Launch Campaign")).toBeInTheDocument());
    expect(mockedCampaigns.myApplications).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedCampaigns.myApplications.mockRejectedValueOnce(new Error("first failure"));
    renderTab();
    await screen.findByText("Couldn't load your applications");

    mockedCampaigns.myApplications.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedCampaigns.myApplications).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load your applications")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("disables the retry button while a retry is pending, so a duplicate click never issues a second concurrent request", async () => {
    const user = userEvent.setup();
    mockedCampaigns.myApplications.mockRejectedValueOnce(new Error("down"));
    renderTab();
    await screen.findByText("Couldn't load your applications");

    mockedCampaigns.myApplications.mockReturnValueOnce(new Promise(() => {}));
    const retryButton = screen.getByRole("button", { name: /retry/i });
    await user.click(retryButton);
    await waitFor(() => expect(retryButton).toBeDisabled());

    await user.click(retryButton);

    expect(mockedCampaigns.myApplications).toHaveBeenCalledTimes(2);
  });
});

describe("CreatorApplicationsTab: a post-withdrawal refresh failure preserves the visible list", () => {
  it("shows a toast (not a full-page error) and keeps the last-loaded applications when the refresh after a successful withdrawal fails", async () => {
    const user = userEvent.setup();
    mockedCampaigns.myApplications.mockResolvedValueOnce({ applications: [application("PENDING")] });
    mockedCampaigns.withdrawApplication.mockResolvedValueOnce({ ok: true });
    mockedCampaigns.myApplications.mockRejectedValueOnce(new Error("network blip"));
    renderTab();
    await screen.findByText("Launch Campaign");

    await user.click(screen.getByRole("button", { name: /withdraw/i }));

    await waitFor(() => expect(mockedCampaigns.myApplications).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(/couldn't refresh your applications/i)).toBeInTheDocument();
    // The withdrawal itself already succeeded and the previously-loaded
    // application is still visible — a stale background refresh must not
    // replace it with a full-page error.
    expect(screen.getByText("Launch Campaign")).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load your applications")).not.toBeInTheDocument();
  });
});
