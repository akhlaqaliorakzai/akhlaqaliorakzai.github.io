import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { CreatorMyCampaignsTab } from "./creator-my-campaigns-tab";
import { creatorCampaignsService } from "@/services/creator-campaigns.service";
import type { CampaignParticipant, ParticipantStatus } from "@/types/campaign-management";

vi.mock("@/services/creator-campaigns.service", () => ({
  creatorCampaignsService: { myParticipations: vi.fn() },
}));

const mockedCampaigns = vi.mocked(creatorCampaignsService);

function participant(status: ParticipantStatus, overrides: Partial<CampaignParticipant> = {}): CampaignParticipant {
  return {
    id: "p-1",
    campaignId: "campaign-1",
    creatorProfileId: "creator-1",
    applicationId: "app-1",
    status,
    addedByUserId: "admin-1",
    removedAt: null,
    removedReason: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    campaign: { id: "campaign-1", title: "Launch Campaign", slug: "launch-campaign", status: "ACTIVE", requiresBrandApproval: false },
    ...overrides,
  };
}

function renderTab() {
  return render(
    <MemoryRouter>
      <CreatorMyCampaignsTab />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedCampaigns.myParticipations.mockReset();
});

describe("CreatorMyCampaignsTab: loading", () => {
  it("shows a loading skeleton (not a blank page) before the request resolves", () => {
    mockedCampaigns.myParticipations.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderTab();

    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
    expect(screen.queryByText("Launch Campaign")).not.toBeInTheDocument();
  });
});

describe("CreatorMyCampaignsTab: historical participation statuses", () => {
  it("shows the empty state when the creator has never been accepted into a campaign", async () => {
    mockedCampaigns.myParticipations.mockResolvedValueOnce({ participations: [] });
    renderTab();

    expect(await screen.findByText("No accepted campaigns yet")).toBeInTheDocument();
  });

  it("renders active, removed, and completed participations side by side, each linking to its campaign", async () => {
    mockedCampaigns.myParticipations.mockResolvedValueOnce({
      participations: [
        participant("ACTIVE", { id: "p1", campaignId: "c1", campaign: { id: "c1", title: "Active Campaign", slug: "a", status: "ACTIVE", requiresBrandApproval: false } }),
        participant("REMOVED", { id: "p2", campaignId: "c2", campaign: { id: "c2", title: "Removed Campaign", slug: "r", status: "ACTIVE", requiresBrandApproval: false } }),
        participant("COMPLETED", { id: "p3", campaignId: "c3", campaign: { id: "c3", title: "Completed Campaign", slug: "c", status: "COMPLETED", requiresBrandApproval: false } }),
      ],
    });
    renderTab();

    await screen.findByText("Active Campaign");
    expect(screen.getByText("Removed Campaign")).toBeInTheDocument();
    expect(screen.getByText("Completed Campaign")).toBeInTheDocument();

    const links = screen.getAllByRole("link");
    expect(links.map((l) => l.getAttribute("href"))).toEqual([
      "/app/creator/campaigns/c1",
      "/app/creator/campaigns/c2",
      "/app/creator/campaigns/c3",
    ]);
  });
});

describe("CreatorMyCampaignsTab: campaign status vs. participation status never collide", () => {
  it("never shows two identical 'Active' badges on an active participation in an active campaign", async () => {
    mockedCampaigns.myParticipations.mockResolvedValueOnce({
      participations: [participant("ACTIVE", { campaign: { id: "c1", title: "Active Campaign", slug: "a", status: "ACTIVE", requiresBrandApproval: false } })],
    });
    renderTab();

    await screen.findByText("Active Campaign");
    // The campaign's own lifecycle status still reads "Active" exactly once...
    expect(screen.getByText("Active")).toBeInTheDocument();
    // ...and the creator's own standing uses distinct wording, never the bare word "Active".
    expect(screen.getByText("Participating")).toBeInTheDocument();
    expect(screen.queryAllByText("Active")).toHaveLength(1);
  });

  it("never shows two identical 'Completed' badges on a completed participation in a completed campaign", async () => {
    mockedCampaigns.myParticipations.mockResolvedValueOnce({
      participations: [participant("COMPLETED", { campaign: { id: "c1", title: "Wrapped Campaign", slug: "w", status: "COMPLETED", requiresBrandApproval: false } })],
    });
    renderTab();

    await screen.findByText("Wrapped Campaign");
    expect(screen.getByText("Completed")).toBeInTheDocument();
    expect(screen.getByText("Participation complete")).toBeInTheDocument();
    expect(screen.queryAllByText("Completed")).toHaveLength(1);
  });

  it("a removed participation still shows the campaign's real status plus a distinct 'Removed' badge", async () => {
    mockedCampaigns.myParticipations.mockResolvedValueOnce({
      participations: [participant("REMOVED", { campaign: { id: "c1", title: "Still Active Campaign", slug: "s", status: "ACTIVE", requiresBrandApproval: false } })],
    });
    renderTab();

    await screen.findByText("Still Active Campaign");
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("Removed")).toBeInTheDocument();
  });
});

describe("CreatorMyCampaignsTab: reliability (initial load error/retry)", () => {
  it("shows a retry-able error state, not a permanent skeleton, when the initial load fails", async () => {
    mockedCampaigns.myParticipations.mockRejectedValueOnce(new Error("network down"));
    renderTab();

    expect(await screen.findByText("Couldn't load your campaigns")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("never leaves a stuck skeleton once the failed initial load settles", async () => {
    mockedCampaigns.myParticipations.mockRejectedValueOnce(new Error("network down"));
    const { container } = renderTab();

    await screen.findByText("Couldn't load your campaigns");
    expect(container.querySelector(".animate-pulse")).not.toBeInTheDocument();
  });

  it("retry re-calls the request and restores the campaign list on success", async () => {
    const user = userEvent.setup();
    mockedCampaigns.myParticipations.mockRejectedValueOnce(new Error("down"));
    renderTab();
    await screen.findByText("Couldn't load your campaigns");

    mockedCampaigns.myParticipations.mockResolvedValueOnce({
      participations: [participant("ACTIVE", { campaign: { id: "c1", title: "Recovered Campaign", slug: "r", status: "ACTIVE", requiresBrandApproval: false } })],
    });
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Recovered Campaign")).toBeInTheDocument());
    expect(mockedCampaigns.myParticipations).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedCampaigns.myParticipations.mockRejectedValueOnce(new Error("first failure"));
    renderTab();
    await screen.findByText("Couldn't load your campaigns");

    mockedCampaigns.myParticipations.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedCampaigns.myParticipations).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load your campaigns")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("disables the retry button while a retry is pending, so a duplicate click never issues a second concurrent request", async () => {
    const user = userEvent.setup();
    mockedCampaigns.myParticipations.mockRejectedValueOnce(new Error("down"));
    renderTab();
    await screen.findByText("Couldn't load your campaigns");

    mockedCampaigns.myParticipations.mockReturnValueOnce(new Promise(() => {}));
    const retryButton = screen.getByRole("button", { name: /retry/i });
    await user.click(retryButton);
    await waitFor(() => expect(retryButton).toBeDisabled());

    await user.click(retryButton);

    expect(mockedCampaigns.myParticipations).toHaveBeenCalledTimes(2);
  });
});
