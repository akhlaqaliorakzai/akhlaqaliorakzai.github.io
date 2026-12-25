import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { CreatorDiscoveryTab } from "./creator-discovery-tab";
import { creatorCampaignsService } from "@/services/creator-campaigns.service";
import { ApiError } from "@/services/api-client";
import type { Campaign, PaginatedResult } from "@/types/campaign-management";

vi.mock("@/services/creator-campaigns.service", () => ({
  creatorCampaignsService: { list: vi.fn() },
}));

const mockedCampaigns = vi.mocked(creatorCampaignsService);

function campaign(overrides: Partial<Campaign> = {}): Campaign {
  return {
    id: "campaign-1",
    brandId: "brand-1",
    createdByUserId: "admin-1",
    title: "Launch Campaign",
    slug: "launch-campaign",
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

function page(items: Campaign[], overrides: Partial<PaginatedResult<Campaign>> = {}): PaginatedResult<Campaign> {
  return { items, page: 1, pageSize: 9, total: items.length, totalPages: 1, ...overrides };
}

function renderTab() {
  return render(
    <MemoryRouter>
      <CreatorDiscoveryTab />
    </MemoryRouter>,
  );
}

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

beforeEach(() => {
  mockedCampaigns.list.mockReset();
});

describe("CreatorDiscoveryTab: loading", () => {
  it("shows a loading skeleton (not a blank page) before the request resolves", () => {
    mockedCampaigns.list.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderTab();

    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
    expect(screen.queryByText("Launch Campaign")).not.toBeInTheDocument();
  });
});

describe("CreatorDiscoveryTab: deadline labels", () => {
  it("shows 'Xd to apply' for a campaign with a future deadline", async () => {
    mockedCampaigns.list.mockResolvedValueOnce(page([campaign({ applicationDeadline: daysFromNow(5) })]));
    renderTab();

    expect(await screen.findByText("5d to apply")).toBeInTheDocument();
  });

  it("shows 'Closing today' for a campaign whose deadline is today", async () => {
    mockedCampaigns.list.mockResolvedValueOnce(page([campaign({ applicationDeadline: daysFromNow(0) })]));
    renderTab();

    expect(await screen.findByText("Closing today")).toBeInTheDocument();
  });

  it("shows 'Deadline passed' for a campaign whose deadline is already in the past", async () => {
    mockedCampaigns.list.mockResolvedValueOnce(page([campaign({ applicationDeadline: daysFromNow(-3) })]));
    renderTab();

    expect(await screen.findByText("Deadline passed")).toBeInTheDocument();
  });

  it("shows no deadline label at all when the campaign has none", async () => {
    mockedCampaigns.list.mockResolvedValueOnce(page([campaign({ applicationDeadline: null })]));
    renderTab();

    await screen.findByText("Launch Campaign");
    expect(screen.queryByText(/to apply|Closing today|Deadline passed/)).not.toBeInTheDocument();
  });
});

describe("CreatorDiscoveryTab: search and platform filters re-query the backend", () => {
  it("re-fetches with the typed search term and resets to page 1", async () => {
    const user = userEvent.setup();
    mockedCampaigns.list.mockResolvedValueOnce(page([campaign()]));
    renderTab();
    await screen.findByText("Launch Campaign");

    mockedCampaigns.list.mockResolvedValue(page([]));
    await user.type(screen.getByPlaceholderText(/search campaigns/i), "race");

    await waitFor(() =>
      expect(mockedCampaigns.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: expect.stringContaining("race"), page: 1 }),
      ),
    );
  });

  it("re-fetches with the selected platform and resets to page 1", async () => {
    const user = userEvent.setup();
    mockedCampaigns.list.mockResolvedValueOnce(page([campaign()]));
    renderTab();
    await screen.findByText("Launch Campaign");

    mockedCampaigns.list.mockResolvedValueOnce(page([]));
    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: /^X$/ }));

    await waitFor(() => expect(mockedCampaigns.list).toHaveBeenLastCalledWith(expect.objectContaining({ platform: "X", page: 1 })));
  });
});

describe("CreatorDiscoveryTab: empty and pagination states", () => {
  it("shows the no-results empty state when the backend returns nothing for the current filters", async () => {
    mockedCampaigns.list.mockResolvedValueOnce(page([]));
    renderTab();

    expect(await screen.findByText("No campaigns match those filters")).toBeInTheDocument();
  });

  it("renders pagination controls and requests the next page when clicked", async () => {
    const user = userEvent.setup();
    mockedCampaigns.list.mockResolvedValueOnce(page([campaign()], { page: 1, totalPages: 2 }));
    renderTab();
    await screen.findByText("Launch Campaign");

    mockedCampaigns.list.mockResolvedValueOnce(
      page([campaign({ id: "campaign-2", title: "Second Campaign" })], { page: 2, totalPages: 2 }),
    );
    await user.click(screen.getByRole("button", { name: /next/i }));

    await waitFor(() => expect(mockedCampaigns.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
    expect(await screen.findByText("Second Campaign")).toBeInTheDocument();
  });
});

describe("CreatorDiscoveryTab: reliability (initial load error/retry)", () => {
  it("shows a retry-able error state, not a permanent skeleton, when the initial load fails", async () => {
    mockedCampaigns.list.mockRejectedValueOnce(new Error("network down"));
    renderTab();

    expect(await screen.findByText("Couldn't load campaigns")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("never leaves a stuck skeleton once the failed initial load settles", async () => {
    mockedCampaigns.list.mockRejectedValueOnce(new Error("network down"));
    const { container } = renderTab();

    await screen.findByText("Couldn't load campaigns");
    expect(container.querySelector(".animate-pulse")).not.toBeInTheDocument();
  });

  it("retry re-calls the request and renders results on success", async () => {
    const user = userEvent.setup();
    mockedCampaigns.list.mockRejectedValueOnce(new Error("down"));
    renderTab();
    await screen.findByText("Couldn't load campaigns");

    mockedCampaigns.list.mockResolvedValueOnce(page([campaign({ title: "Recovered Campaign" })]));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Recovered Campaign")).toBeInTheDocument());
    expect(mockedCampaigns.list).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedCampaigns.list.mockRejectedValueOnce(new ApiError(500, "first failure"));
    renderTab();
    await screen.findByText("Couldn't load campaigns");

    mockedCampaigns.list.mockRejectedValueOnce(new ApiError(500, "second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedCampaigns.list).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load campaigns")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("disables the retry button while a retry is pending, so a duplicate click never issues a second concurrent request", async () => {
    const user = userEvent.setup();
    mockedCampaigns.list.mockRejectedValueOnce(new Error("down"));
    renderTab();
    await screen.findByText("Couldn't load campaigns");

    mockedCampaigns.list.mockReturnValueOnce(new Promise(() => {}));
    const retryButton = screen.getByRole("button", { name: /retry/i });
    await user.click(retryButton);
    await waitFor(() => expect(retryButton).toBeDisabled());

    await user.click(retryButton);

    expect(mockedCampaigns.list).toHaveBeenCalledTimes(2);
  });
});

describe("CreatorDiscoveryTab: refresh failure after filters change preserves prior results", () => {
  it("keeps showing the last loaded campaigns (with an inline retry banner) when a filter-triggered refetch fails", async () => {
    const user = userEvent.setup();
    mockedCampaigns.list.mockResolvedValueOnce(page([campaign({ title: "Still Visible Campaign" })]));
    renderTab();
    await screen.findByText("Still Visible Campaign");

    mockedCampaigns.list.mockRejectedValueOnce(new Error("network blip"));
    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: /^X$/ }));

    expect(await screen.findByText(/couldn't refresh campaigns/i)).toBeInTheDocument();
    expect(screen.getByText("Still Visible Campaign")).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load campaigns")).not.toBeInTheDocument();
  });
});

describe("CreatorDiscoveryTab: stale-response protection across rapid filter changes", () => {
  it("does not let a slow, now-stale request for a previous search term overwrite the latest results", async () => {
    mockedCampaigns.list.mockResolvedValueOnce(page([campaign({ title: "Initial Campaign" })]));
    renderTab();
    await screen.findByText("Initial Campaign");

    let resolveStale!: (value: PaginatedResult<Campaign>) => void;
    const pendingStale = new Promise<PaginatedResult<Campaign>>((resolve) => {
      resolveStale = resolve;
    });
    mockedCampaigns.list.mockReturnValueOnce(pendingStale);
    mockedCampaigns.list.mockResolvedValueOnce(page([campaign({ id: "campaign-2", title: "Latest Campaign" })]));

    const searchInput = screen.getByPlaceholderText(/search campaigns/i);
    // Two distinct search terms fired in quick succession — the first
    // request (for "a") is still pending when the second (for "b") is sent.
    fireEvent.change(searchInput, { target: { value: "a" } });
    fireEvent.change(searchInput, { target: { value: "b" } });

    await screen.findByText("Latest Campaign");

    // The stale "a" search finally resolves — it must be discarded, not
    // overwrite the newer "b" search's already-rendered results.
    resolveStale(page([campaign({ id: "campaign-stale", title: "Stale Campaign" })]));

    await waitFor(() => expect(mockedCampaigns.list).toHaveBeenCalledTimes(3));
    expect(screen.getByText("Latest Campaign")).toBeInTheDocument();
    expect(screen.queryByText("Stale Campaign")).not.toBeInTheDocument();
  });
});
