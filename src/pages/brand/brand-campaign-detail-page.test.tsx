import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import BrandCampaignDetailPage from "./brand-campaign-detail-page";
import { brandCampaignsService } from "@/services/brand-campaigns.service";
import { ApiError } from "@/services/api-client";
import { APP_ROUTES } from "@/constants/app-routes";
import type { Campaign, CampaignReviewStatus } from "@/types/campaign-management";

vi.mock("@/services/brand-campaigns.service", () => ({
  brandCampaignsService: {
    get: vi.fn(),
    submitForReview: vi.fn(),
    withdrawReview: vi.fn(),
    listDeliverables: vi.fn(),
    createDeliverable: vi.fn(),
    listParticipants: vi.fn(),
    listSubmissions: vi.fn(),
    reviewSubmission: vi.fn(),
  },
}));

const mockedService = vi.mocked(brandCampaignsService);

function campaign(overrides: Partial<Campaign> = {}): Campaign {
  return {
    id: "campaign-a",
    brandId: "brand-1",
    createdByUserId: "admin-1",
    title: "Spring Launch",
    slug: "spring-launch",
    description: "A full description.",
    objective: "Grow reach",
    status: "ACTIVE",
    reviewStatus: null,
    startDate: null,
    endDate: null,
    applicationDeadline: null,
    requirements: [],
    eligibilityCriteria: [],
    targetPlatforms: [],
    deliverableSummary: null,
    referenceLinks: [],
    budgetAmount: null,
    currency: "USD",
    participantLimit: null,
    submissionInstructions: null,
    requiresBrandApproval: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    brand: { id: "brand-1", companyName: "Acme Co" },
    ...overrides,
  };
}

function renderPage(id = "campaign-a") {
  return render(
    <MemoryRouter initialEntries={[`/app/brand/campaigns/${id}`]}>
      <Routes>
        <Route path="/app/brand/campaigns/:id" element={<BrandCampaignDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

/** Renders the real page alongside a same-route sibling link so a click can change `:id` without unmounting the page — the exact scenario a stale in-flight request needs to survive. */
function renderWithNavigation(firstId: string, secondId: string) {
  function Harness() {
    return (
      <>
        <Link to={`/app/brand/campaigns/${secondId}`}>Go to other campaign</Link>
        <BrandCampaignDetailPage />
      </>
    );
  }
  return render(
    <MemoryRouter initialEntries={[`/app/brand/campaigns/${firstId}`]}>
      <Routes>
        <Route path="/app/brand/campaigns/:id" element={<Harness />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedService.get.mockReset();
  mockedService.listDeliverables.mockReset().mockResolvedValue({ deliverables: [] });
  mockedService.listParticipants.mockReset().mockResolvedValue({ participants: [] });
  mockedService.listSubmissions.mockReset().mockResolvedValue({ items: [], page: 1, pageSize: 50, total: 0, totalPages: 1 });
});

describe("BrandCampaignDetailPage: loading", () => {
  it("shows a loading spinner (not a blank page) before the request resolves", () => {
    mockedService.get.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderPage();

    expect(container.querySelector(".animate-spin")).toBeInTheDocument();
    expect(screen.queryByText("Spring Launch")).not.toBeInTheDocument();
  });
});

describe("BrandCampaignDetailPage: successful rendering", () => {
  it("renders the title, status badge, description, and objective", async () => {
    mockedService.get.mockResolvedValueOnce({ campaign: campaign(), reviews: [] });
    renderPage();

    expect(await screen.findByText("Spring Launch")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("A full description.")).toBeInTheDocument();
    expect(screen.getByText("Grow reach")).toBeInTheDocument();
  });

  it("shows the Edit action and review controls for a DRAFT brand-authored campaign, editable", async () => {
    mockedService.get.mockResolvedValueOnce({
      campaign: campaign({ reviewStatus: "DRAFT" as CampaignReviewStatus }),
      reviews: [],
    });
    renderPage();

    await screen.findByText("Spring Launch");
    expect(screen.getByRole("link", { name: /edit/i })).toHaveAttribute(
      "href",
      APP_ROUTES.brand.campaignEdit("campaign-a"),
    );
  });

  it("hides the Edit action for a non-editable review status", async () => {
    mockedService.get.mockResolvedValueOnce({
      campaign: campaign({ reviewStatus: "PENDING_REVIEW" as CampaignReviewStatus }),
      reviews: [],
    });
    renderPage();

    await screen.findByText("Spring Launch");
    expect(screen.queryByRole("link", { name: /edit/i })).not.toBeInTheDocument();
  });

  it("never renders review controls for an Admin-created campaign (reviewStatus: null)", async () => {
    mockedService.get.mockResolvedValueOnce({ campaign: campaign({ reviewStatus: null }), reviews: [] });
    renderPage();

    await screen.findByText("Spring Launch");
    expect(screen.queryByRole("button", { name: /submit for review/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /withdraw/i })).not.toBeInTheDocument();
  });
});

describe("BrandCampaignDetailPage: not-found vs. unexpected failure", () => {
  it("shows the dead-end 'Campaign not found' message (no Retry) on a genuine 404", async () => {
    mockedService.get.mockRejectedValueOnce(new ApiError(404, "Campaign not found."));
    renderPage();

    expect(await screen.findByText("Campaign not found")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to campaigns/i })).toHaveAttribute("href", APP_ROUTES.brand.campaigns);
    expect(screen.queryByRole("button", { name: /retry/i })).not.toBeInTheDocument();
  });

  it("shows a retry-able error state (not 'not found') on a network failure", async () => {
    mockedService.get.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    renderPage();

    expect(await screen.findByText("Couldn't load this campaign")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText("Campaign not found")).not.toBeInTheDocument();
    expect(screen.queryByText(/failed to fetch/i)).not.toBeInTheDocument();
  });

  it("shows a retry-able error state on an HTTP 500", async () => {
    mockedService.get.mockRejectedValueOnce(new ApiError(500, "Internal error"));
    renderPage();

    expect(await screen.findByText("Couldn't load this campaign")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText("Campaign not found")).not.toBeInTheDocument();
  });

  it("retry re-calls the request and renders the campaign on success", async () => {
    const user = userEvent.setup();
    mockedService.get.mockRejectedValueOnce(new ApiError(500, "Internal error"));
    renderPage();
    await screen.findByText("Couldn't load this campaign");

    mockedService.get.mockResolvedValueOnce({ campaign: campaign(), reviews: [] });
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Spring Launch")).toBeInTheDocument());
    expect(mockedService.get).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedService.get.mockRejectedValueOnce(new ApiError(500, "first failure"));
    renderPage();
    await screen.findByText("Couldn't load this campaign");

    mockedService.get.mockRejectedValueOnce(new ApiError(500, "second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedService.get).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load this campaign")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });

  it("never issues a second request from a follow-up click while a retry is still pending", async () => {
    const user = userEvent.setup();
    mockedService.get.mockRejectedValueOnce(new ApiError(500, "Internal error"));
    renderPage();
    await screen.findByText("Couldn't load this campaign");

    mockedService.get.mockReturnValueOnce(new Promise(() => {}));
    const retryButton = screen.getByRole("button", { name: /retry/i });
    await user.click(retryButton);
    await waitFor(() => expect(retryButton).toBeDisabled());

    await user.click(retryButton);

    expect(mockedService.get).toHaveBeenCalledTimes(2);
  });
});

describe("BrandCampaignDetailPage: stale-response protection across a route id change", () => {
  it("does not let a slow, now-stale request for the previous id overwrite the newer campaign's data", async () => {
    const user = userEvent.setup();
    let resolveFirst!: (value: { campaign: Campaign; reviews: never[] }) => void;
    const pendingFirst = new Promise<{ campaign: Campaign; reviews: never[] }>((resolve) => {
      resolveFirst = resolve;
    });
    mockedService.get.mockReturnValueOnce(pendingFirst);
    mockedService.get.mockResolvedValueOnce({
      campaign: campaign({ id: "campaign-b", title: "Summer Push" }),
      reviews: [],
    });

    renderWithNavigation("campaign-a", "campaign-b");

    await user.click(screen.getByRole("link", { name: /go to other campaign/i }));
    await screen.findByText("Summer Push");

    // The slow first request (for campaign-a) finally resolves — it must be
    // discarded, not overwrite campaign-b's already-rendered, newer data.
    resolveFirst({ campaign: campaign({ id: "campaign-a", title: "Spring Launch" }), reviews: [] });

    await waitFor(() => expect(mockedService.get).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Summer Push")).toBeInTheDocument();
    expect(screen.queryByText("Spring Launch")).not.toBeInTheDocument();
  });

  it("clears a previous id's 'not found' state when navigating to a different, loading campaign", async () => {
    const user = userEvent.setup();
    mockedService.get.mockRejectedValueOnce(new ApiError(404, "Campaign not found."));
    let resolveSecond!: (value: { campaign: Campaign; reviews: never[] }) => void;
    const pendingSecond = new Promise<{ campaign: Campaign; reviews: never[] }>((resolve) => {
      resolveSecond = resolve;
    });
    mockedService.get.mockReturnValueOnce(pendingSecond);

    renderWithNavigation("campaign-missing", "campaign-b");
    await screen.findByText("Campaign not found");

    await user.click(screen.getByRole("link", { name: /go to other campaign/i }));

    // Mid-flight for campaign-b: must show loading, not the stale "not found" from campaign-missing.
    expect(screen.queryByText("Campaign not found")).not.toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).toBeInTheDocument();

    resolveSecond({ campaign: campaign({ id: "campaign-b", title: "Summer Push" }), reviews: [] });
    await waitFor(() => expect(screen.getByText("Summer Push")).toBeInTheDocument());
  });
});
