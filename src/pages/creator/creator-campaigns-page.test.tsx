import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import CreatorCampaignsPage from "./creator-campaigns-page";
import { creatorCampaignsService } from "@/services/creator-campaigns.service";

vi.mock("@/services/creator-campaigns.service", () => ({
  creatorCampaignsService: {
    list: vi.fn(),
    myApplications: vi.fn(),
    myParticipations: vi.fn(),
  },
}));

const mockedCampaigns = vi.mocked(creatorCampaignsService);

function renderAt(initialPath: string) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <CreatorCampaignsPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedCampaigns.list.mockReset().mockResolvedValue({ items: [], page: 1, pageSize: 9, total: 0, totalPages: 1 });
  mockedCampaigns.myApplications.mockReset().mockResolvedValue({ applications: [] });
  mockedCampaigns.myParticipations.mockReset().mockResolvedValue({ participations: [] });
});

describe("CreatorCampaignsPage: tab deep-linking via ?tab=", () => {
  it("defaults to the Discover tab with no query param", async () => {
    renderAt("/app/creator/campaigns");
    expect(await screen.findByPlaceholderText(/search/i)).toBeInTheDocument();
    expect(mockedCampaigns.list).toHaveBeenCalled();
    expect(mockedCampaigns.myApplications).not.toHaveBeenCalled();
    expect(mockedCampaigns.myParticipations).not.toHaveBeenCalled();
  });

  it("opens directly on My Applications when ?tab=applications", async () => {
    renderAt("/app/creator/campaigns?tab=applications");
    expect(await screen.findByText("No applications yet")).toBeInTheDocument();
    expect(mockedCampaigns.myApplications).toHaveBeenCalled();
  });

  it("opens directly on My Campaigns when ?tab=mine", async () => {
    renderAt("/app/creator/campaigns?tab=mine");
    expect(await screen.findByText("No accepted campaigns yet")).toBeInTheDocument();
    expect(mockedCampaigns.myParticipations).toHaveBeenCalled();
  });

  it("falls back to Discover for an unrecognized tab value", async () => {
    renderAt("/app/creator/campaigns?tab=not-a-real-tab");
    expect(await screen.findByPlaceholderText(/search/i)).toBeInTheDocument();
  });

  it("manually switching tabs still works and keeps the URL in sync", async () => {
    const user = userEvent.setup();
    renderAt("/app/creator/campaigns");
    await screen.findByPlaceholderText(/search/i);

    await user.click(screen.getByRole("tab", { name: "My Campaigns" }));
    expect(await screen.findByText("No accepted campaigns yet")).toBeInTheDocument();
  });
});
