import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BrandParticipantsPanel } from "./brand-participants-panel";
import { brandCampaignsService } from "@/services/brand-campaigns.service";
import type { CampaignParticipant } from "@/types/campaign-management";

vi.mock("@/services/brand-campaigns.service", () => ({
  brandCampaignsService: {
    listParticipants: vi.fn(),
  },
}));

const mockedService = vi.mocked(brandCampaignsService);

function participant(overrides: Partial<CampaignParticipant> = {}): CampaignParticipant {
  return {
    id: "participant-1",
    campaignId: "campaign-1",
    creatorProfileId: "creator-1",
    applicationId: "app-1",
    status: "ACTIVE",
    addedByUserId: "admin-1",
    removedAt: null,
    removedReason: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    campaign: { id: "campaign-1", title: "Spring Launch", slug: "spring-launch", status: "ACTIVE", requiresBrandApproval: false },
    creatorProfile: { id: "creator-1", displayName: "Jordan Lee", countryRegion: "Canada" },
    ...overrides,
  };
}

function renderPanel(campaignId = "campaign-1") {
  return render(<BrandParticipantsPanel campaignId={campaignId} />);
}

beforeEach(() => {
  mockedService.listParticipants.mockReset();
});

describe("BrandParticipantsPanel: loading", () => {
  it("shows a loading skeleton (not a blank area) before the request resolves", () => {
    mockedService.listParticipants.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderPanel();

    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
    expect(screen.queryByText("Jordan Lee")).not.toBeInTheDocument();
  });
});

describe("BrandParticipantsPanel: successful loading (unchanged)", () => {
  it("renders participants once the request resolves", async () => {
    mockedService.listParticipants.mockResolvedValueOnce({ participants: [participant()] });
    renderPanel();

    expect(await screen.findByText("Jordan Lee")).toBeInTheDocument();
    expect(screen.getByText("Participating")).toBeInTheDocument();
  });

  it("shows the legitimate empty state when no creators are assigned yet", async () => {
    mockedService.listParticipants.mockResolvedValueOnce({ participants: [] });
    renderPanel();

    expect(await screen.findByText("No creators assigned yet")).toBeInTheDocument();
  });
});

describe("BrandParticipantsPanel: reliability (initial load error/retry)", () => {
  it("shows a retry-able error state, not a permanent skeleton, when the initial load fails", async () => {
    mockedService.listParticipants.mockRejectedValueOnce(new Error("network down"));
    renderPanel();

    expect(await screen.findByText("Couldn't load participants")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("never leaves a stuck skeleton once the failed initial load settles", async () => {
    mockedService.listParticipants.mockRejectedValueOnce(new Error("network down"));
    const { container } = renderPanel();

    await screen.findByText("Couldn't load participants");
    expect(container.querySelector(".animate-pulse")).not.toBeInTheDocument();
  });

  it("shows a retry-able error state on an HTTP 500", async () => {
    mockedService.listParticipants.mockRejectedValueOnce(new Error("Internal error"));
    renderPanel();

    expect(await screen.findByText("Couldn't load participants")).toBeInTheDocument();
    expect(screen.queryByText(/internal error/i)).not.toBeInTheDocument();
  });

  it("retry re-calls the request and renders the participants for the same campaign on success", async () => {
    const user = userEvent.setup();
    mockedService.listParticipants.mockRejectedValueOnce(new Error("down"));
    renderPanel();
    await screen.findByText("Couldn't load participants");

    mockedService.listParticipants.mockResolvedValueOnce({ participants: [participant()] });
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Jordan Lee")).toBeInTheDocument());
    expect(mockedService.listParticipants).toHaveBeenCalledTimes(2);
    expect(mockedService.listParticipants).toHaveBeenCalledWith("campaign-1");
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedService.listParticipants.mockRejectedValueOnce(new Error("first failure"));
    renderPanel();
    await screen.findByText("Couldn't load participants");

    mockedService.listParticipants.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedService.listParticipants).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load participants")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("disables the retry button while a retry is pending, so a duplicate click never issues a second concurrent request", async () => {
    const user = userEvent.setup();
    mockedService.listParticipants.mockRejectedValueOnce(new Error("down"));
    renderPanel();
    await screen.findByText("Couldn't load participants");

    mockedService.listParticipants.mockReturnValueOnce(new Promise(() => {}));
    const retryButton = screen.getByRole("button", { name: /retry/i });
    await user.click(retryButton);
    await waitFor(() => expect(retryButton).toBeDisabled());

    await user.click(retryButton);

    expect(mockedService.listParticipants).toHaveBeenCalledTimes(2);
  });
});
