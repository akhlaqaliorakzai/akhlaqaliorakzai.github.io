import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import AdminCampaignsPage from "./admin-campaigns-page";
import { adminCampaignsService } from "@/services/admin-campaigns.service";
import { ApiError } from "@/services/api-client";
import type { Campaign, PaginatedResult } from "@/types/campaign-management";

vi.mock("@/services/admin-campaigns.service", () => ({
  adminCampaignsService: { list: vi.fn() },
}));

const mockedCampaigns = vi.mocked(adminCampaignsService);

function campaign(overrides: Partial<Campaign> = {}): Campaign {
  return {
    id: "campaign-1",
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

function page(items: Campaign[], overrides: Partial<PaginatedResult<Campaign>> = {}): PaginatedResult<Campaign> {
  return { items, page: 1, pageSize: 10, total: items.length, totalPages: 1, ...overrides };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <AdminCampaignsPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedCampaigns.list.mockReset();
});

describe("AdminCampaignsPage: loading", () => {
  it("shows a loading skeleton (not a blank page) before the request resolves", () => {
    mockedCampaigns.list.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderPage();

    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
    expect(screen.queryByText("Spring Launch")).not.toBeInTheDocument();
  });
});

describe("AdminCampaignsPage: successful loading and navigation", () => {
  it("renders the campaign list once the request resolves", async () => {
    mockedCampaigns.list.mockResolvedValueOnce(page([campaign()]));
    renderPage();

    expect(await screen.findByText("Spring Launch")).toBeInTheDocument();
    expect(screen.getByText("Acme Co", { exact: false })).toBeInTheDocument();
  });

  it("keeps the existing New campaign link and campaign detail links intact", async () => {
    mockedCampaigns.list.mockResolvedValueOnce(page([campaign()]));
    renderPage();

    await screen.findByText("Spring Launch");
    expect(screen.getByRole("link", { name: /new campaign/i })).toHaveAttribute("href", "/app/admin/campaigns/new");
    expect(screen.getByRole("link", { name: /spring launch/i })).toHaveAttribute("href", "/app/admin/campaigns/campaign-1");
  });

  it("shows the no-campaigns empty state when the backend returns nothing", async () => {
    mockedCampaigns.list.mockResolvedValueOnce(page([]));
    renderPage();

    expect(await screen.findByText("No campaigns match those filters")).toBeInTheDocument();
  });
});

describe("AdminCampaignsPage: search, status, pending-review toggle, and pagination re-query the backend", () => {
  it("re-fetches with the typed search term and resets to page 1", async () => {
    mockedCampaigns.list.mockResolvedValueOnce(page([campaign()]));
    renderPage();
    await screen.findByText("Spring Launch");

    mockedCampaigns.list.mockResolvedValueOnce(page([]));
    fireEvent.change(screen.getByPlaceholderText(/search by title or description/i), { target: { value: "race" } });

    await waitFor(() =>
      expect(mockedCampaigns.list).toHaveBeenLastCalledWith(expect.objectContaining({ search: "race", page: 1 })),
    );
  });

  it("re-fetches with the selected status and resets to page 1", async () => {
    const user = userEvent.setup();
    mockedCampaigns.list.mockResolvedValueOnce(page([campaign()]));
    renderPage();
    await screen.findByText("Spring Launch");

    mockedCampaigns.list.mockResolvedValueOnce(page([]));
    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "DRAFT" }));

    await waitFor(() => expect(mockedCampaigns.list).toHaveBeenLastCalledWith(expect.objectContaining({ status: "DRAFT", page: 1 })));
  });

  it("re-fetches filtered to pending brand review when the toggle is clicked, and resets to page 1", async () => {
    const user = userEvent.setup();
    mockedCampaigns.list.mockResolvedValueOnce(page([campaign()]));
    renderPage();
    await screen.findByText("Spring Launch");

    mockedCampaigns.list.mockResolvedValueOnce(page([]));
    await user.click(screen.getByRole("button", { name: /pending brand review/i }));

    await waitFor(() => expect(mockedCampaigns.list).toHaveBeenLastCalledWith(expect.objectContaining({ reviewStatus: "PENDING_REVIEW", page: 1 })));
  });

  it("renders pagination controls and requests the next page when clicked", async () => {
    const user = userEvent.setup();
    mockedCampaigns.list.mockResolvedValueOnce(page([campaign()], { page: 1, totalPages: 2 }));
    renderPage();
    await screen.findByText("Spring Launch");

    mockedCampaigns.list.mockResolvedValueOnce(
      page([campaign({ id: "campaign-2", title: "Summer Push" })], { page: 2, totalPages: 2 }),
    );
    await user.click(screen.getByRole("button", { name: /next/i }));

    await waitFor(() => expect(mockedCampaigns.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
    expect(await screen.findByText("Summer Push")).toBeInTheDocument();
  });
});

describe("AdminCampaignsPage: reliability (initial load error/retry)", () => {
  it("shows a retry-able error state, not a permanent skeleton, when the initial load fails", async () => {
    mockedCampaigns.list.mockRejectedValueOnce(new Error("network down"));
    renderPage();

    expect(await screen.findByText("Couldn't load campaigns")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("never leaves a stuck skeleton once the failed initial load settles", async () => {
    mockedCampaigns.list.mockRejectedValueOnce(new Error("network down"));
    const { container } = renderPage();

    await screen.findByText("Couldn't load campaigns");
    expect(container.querySelector(".animate-pulse")).not.toBeInTheDocument();
  });

  it("retry re-calls the request and renders the list on success", async () => {
    const user = userEvent.setup();
    mockedCampaigns.list.mockRejectedValueOnce(new Error("down"));
    renderPage();
    await screen.findByText("Couldn't load campaigns");

    mockedCampaigns.list.mockResolvedValueOnce(page([campaign({ title: "Recovered Campaign" })]));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Recovered Campaign")).toBeInTheDocument());
    expect(mockedCampaigns.list).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedCampaigns.list.mockRejectedValueOnce(new ApiError(500, "first failure"));
    renderPage();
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
    renderPage();
    await screen.findByText("Couldn't load campaigns");

    mockedCampaigns.list.mockReturnValueOnce(new Promise(() => {}));
    const retryButton = screen.getByRole("button", { name: /retry/i });
    await user.click(retryButton);
    await waitFor(() => expect(retryButton).toBeDisabled());

    await user.click(retryButton);

    expect(mockedCampaigns.list).toHaveBeenCalledTimes(2);
  });
});

describe("AdminCampaignsPage: refresh failure preserves prior results", () => {
  it("keeps showing the last loaded campaigns (with an inline retry banner) when a filter-triggered refetch fails", async () => {
    const user = userEvent.setup();
    mockedCampaigns.list.mockResolvedValueOnce(page([campaign({ title: "Still Visible Campaign" })]));
    renderPage();
    await screen.findByText("Still Visible Campaign");

    mockedCampaigns.list.mockRejectedValueOnce(new Error("network blip"));
    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "DRAFT" }));

    expect(await screen.findByText(/couldn't refresh campaigns/i)).toBeInTheDocument();
    expect(screen.getByText("Still Visible Campaign")).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load campaigns")).not.toBeInTheDocument();
  });
});

describe("AdminCampaignsPage: stale-response protection across rapid filter changes", () => {
  it("does not let a slow, now-stale request for a previous search term overwrite the latest results", async () => {
    mockedCampaigns.list.mockResolvedValueOnce(page([campaign({ title: "Initial Campaign" })]));
    renderPage();
    await screen.findByText("Initial Campaign");

    let resolveStale!: (value: PaginatedResult<Campaign>) => void;
    const pendingStale = new Promise<PaginatedResult<Campaign>>((resolve) => {
      resolveStale = resolve;
    });
    mockedCampaigns.list.mockReturnValueOnce(pendingStale);
    mockedCampaigns.list.mockResolvedValueOnce(page([campaign({ id: "campaign-2", title: "Latest Campaign" })]));

    const searchInput = screen.getByPlaceholderText(/search by title or description/i);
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
