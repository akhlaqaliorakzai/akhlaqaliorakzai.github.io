import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import AdminCampaignEditPage from "./admin-campaign-edit-page";
import { adminCampaignsService } from "@/services/admin-campaigns.service";
import { ApiError } from "@/services/api-client";
import type { Campaign } from "@/types/campaign-management";

vi.mock("@/services/admin-campaigns.service", () => ({
  adminCampaignsService: {
    get: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockedService = vi.mocked(adminCampaignsService);

function campaign(overrides: Partial<Campaign> = {}): Campaign {
  return {
    id: "campaign-1",
    brandId: "brand-1",
    createdByUserId: "admin-1",
    title: "Spring Launch",
    slug: "spring-launch",
    description: "A full description.",
    objective: "Grow reach",
    status: "DRAFT",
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

function renderPage(id = "campaign-1") {
  return render(
    <MemoryRouter initialEntries={[`/app/admin/campaigns/${id}/edit`]}>
      <Routes>
        <Route path="/app/admin/campaigns/:id/edit" element={<AdminCampaignEditPage />} />
        <Route path="/app/admin/campaigns/:id" element={<div>Campaign detail page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

/** Renders the real page alongside a same-route sibling link so a click can change `:id` without unmounting the page — the exact scenario a stale in-flight request needs to survive. */
function renderWithNavigation(firstId: string, secondId: string) {
  function Harness() {
    return (
      <>
        <Link to={`/app/admin/campaigns/${secondId}/edit`}>Go to other campaign</Link>
        <AdminCampaignEditPage />
      </>
    );
  }
  return render(
    <MemoryRouter initialEntries={[`/app/admin/campaigns/${firstId}/edit`]}>
      <Routes>
        <Route path="/app/admin/campaigns/:id/edit" element={<Harness />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedService.get.mockReset();
  mockedService.update.mockReset();
});

describe("AdminCampaignEditPage: loading", () => {
  it("shows a loading spinner (not a blank page) before the request resolves", () => {
    mockedService.get.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderPage();

    expect(container.querySelector(".animate-spin")).toBeInTheDocument();
    expect(screen.queryByLabelText("Title")).not.toBeInTheDocument();
  });
});

describe("AdminCampaignEditPage: successful loading and form population (unchanged)", () => {
  it("renders the form pre-filled with the loaded campaign's fields", async () => {
    mockedService.get.mockResolvedValueOnce({ campaign: campaign(), reviews: [] });
    renderPage();

    expect(await screen.findByLabelText("Title")).toHaveValue("Spring Launch");
    expect(screen.getByLabelText("Description")).toHaveValue("A full description.");
    expect(screen.getByLabelText("Objective")).toHaveValue("Grow reach");
  });

  it("shows the campaign title in the page header", async () => {
    mockedService.get.mockResolvedValueOnce({ campaign: campaign(), reviews: [] });
    renderPage();

    expect(await screen.findByText("Edit campaign")).toBeInTheDocument();
    expect(screen.getAllByText("Spring Launch").length).toBeGreaterThan(0);
  });
});

describe("AdminCampaignEditPage: not-found vs. unexpected failure", () => {
  it("shows the dead-end 'Campaign not found' message (no Retry) on a genuine 404", async () => {
    mockedService.get.mockRejectedValueOnce(new ApiError(404, "Campaign not found."));
    renderPage();

    expect(await screen.findByText("Campaign not found")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to campaigns/i })).toHaveAttribute("href", "/app/admin/campaigns");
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

  it("shows a retry-able error state on an unexpected exception, and it remains recoverable", async () => {
    mockedService.get.mockRejectedValueOnce(new Error("something unexpected"));
    renderPage();

    expect(await screen.findByText("Couldn't load this campaign")).toBeInTheDocument();
    expect(screen.queryByText(/something unexpected/i)).not.toBeInTheDocument();
  });
});

describe("AdminCampaignEditPage: retry behavior", () => {
  it("retry re-calls the request and renders the populated form on success", async () => {
    const user = userEvent.setup();
    mockedService.get.mockRejectedValueOnce(new ApiError(500, "Internal error"));
    renderPage();
    await screen.findByText("Couldn't load this campaign");

    mockedService.get.mockResolvedValueOnce({ campaign: campaign({ title: "Recovered Campaign" }), reviews: [] });
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByLabelText("Title")).toHaveValue("Recovered Campaign"));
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

describe("AdminCampaignEditPage: stale-response protection across a route id change", () => {
  it("loads the newly selected campaign's form when the route id changes", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ campaign: campaign(), reviews: [] });
    mockedService.get.mockResolvedValueOnce({
      campaign: campaign({ id: "campaign-2", title: "Summer Push" }),
      reviews: [],
    });

    renderWithNavigation("campaign-1", "campaign-2");
    await screen.findByLabelText("Title");

    await user.click(screen.getByRole("link", { name: /go to other campaign/i }));

    await waitFor(() => expect(screen.getByLabelText("Title")).toHaveValue("Summer Push"));
    expect(mockedService.get).toHaveBeenCalledTimes(2);
  });

  it("does not let a slow, now-stale request for the previous id overwrite the newer campaign's data", async () => {
    const user = userEvent.setup();
    let resolveFirst!: (value: { campaign: Campaign; reviews: never[] }) => void;
    const pendingFirst = new Promise<{ campaign: Campaign; reviews: never[] }>((resolve) => {
      resolveFirst = resolve;
    });
    mockedService.get.mockReturnValueOnce(pendingFirst);
    mockedService.get.mockResolvedValueOnce({
      campaign: campaign({ id: "campaign-2", title: "Summer Push" }),
      reviews: [],
    });

    renderWithNavigation("campaign-1", "campaign-2");

    await user.click(screen.getByRole("link", { name: /go to other campaign/i }));
    await waitFor(() => expect(screen.getByLabelText("Title")).toHaveValue("Summer Push"));

    // The slow first request (for campaign-1) finally resolves — it must be
    // discarded, not overwrite campaign-2's already-rendered, newer data.
    resolveFirst({ campaign: campaign({ id: "campaign-1", title: "Spring Launch" }), reviews: [] });

    await waitFor(() => expect(mockedService.get).toHaveBeenCalledTimes(2));
    expect(screen.getByLabelText("Title")).toHaveValue("Summer Push");
  });

  it("clears a previous id's 'not found' state when navigating to a different, loading campaign", async () => {
    const user = userEvent.setup();
    mockedService.get.mockRejectedValueOnce(new ApiError(404, "Campaign not found."));
    let resolveSecond!: (value: { campaign: Campaign; reviews: never[] }) => void;
    const pendingSecond = new Promise<{ campaign: Campaign; reviews: never[] }>((resolve) => {
      resolveSecond = resolve;
    });
    mockedService.get.mockReturnValueOnce(pendingSecond);

    renderWithNavigation("campaign-missing", "campaign-2");
    await screen.findByText("Campaign not found");

    await user.click(screen.getByRole("link", { name: /go to other campaign/i }));

    // Mid-flight for campaign-2: must show loading, not the stale "not found" from campaign-missing.
    expect(screen.queryByText("Campaign not found")).not.toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).toBeInTheDocument();

    resolveSecond({ campaign: campaign({ id: "campaign-2", title: "Summer Push" }), reviews: [] });
    await waitFor(() => expect(screen.getByLabelText("Title")).toHaveValue("Summer Push"));
  });
});

describe("AdminCampaignEditPage: existing form validation remains intact", () => {
  it("shows a validation error and never submits when the title is cleared", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ campaign: campaign(), reviews: [] });
    renderPage();
    await screen.findByLabelText("Title");

    await user.clear(screen.getByLabelText("Title"));
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    expect(await screen.findByText(/at least 3 characters/i)).toBeInTheDocument();
    expect(mockedService.update).not.toHaveBeenCalled();
  });
});

describe("AdminCampaignEditPage: saving (unchanged)", () => {
  it("sends the updated payload and redirects to the campaign detail page on success", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ campaign: campaign(), reviews: [] });
    mockedService.update.mockResolvedValueOnce({ campaign: campaign({ title: "Updated Title" }) });
    renderPage();
    await screen.findByLabelText("Title");

    const titleInput = screen.getByLabelText("Title");
    await user.clear(titleInput);
    await user.type(titleInput, "Updated Title");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() =>
      expect(mockedService.update).toHaveBeenCalledWith("campaign-1", expect.objectContaining({ title: "Updated Title" })),
    );
    expect(await screen.findByText("Campaign detail page")).toBeInTheDocument();
  });

  it("preserves the entered form data and shows the existing error feedback when saving fails", async () => {
    const user = userEvent.setup();
    const { toast } = await import("sonner");
    mockedService.get.mockResolvedValueOnce({ campaign: campaign(), reviews: [] });
    mockedService.update.mockRejectedValueOnce(new ApiError(500, "Internal error"));
    renderPage();
    await screen.findByLabelText("Title");

    const titleInput = screen.getByLabelText("Title");
    await user.clear(titleInput);
    await user.type(titleInput, "Unsaved Edit");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't update campaign", expect.objectContaining({ description: "Internal error" })));
    // The page never navigated away, and the user's in-progress edit is still there.
    expect(screen.getByLabelText("Title")).toHaveValue("Unsaved Edit");
    expect(screen.queryByText("Campaign detail page")).not.toBeInTheDocument();
  });
});
