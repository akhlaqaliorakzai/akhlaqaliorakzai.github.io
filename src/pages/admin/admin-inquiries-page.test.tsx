import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AdminInquiriesPage from "./admin-inquiries-page";
import { adminCampaignInquiriesService } from "@/services/admin-campaign-inquiries.service";
import type { AdminCampaignInquiryListItem } from "@/types/campaign-inquiry";
import type { PaginatedResult } from "@/types/campaign-management";

vi.mock("@/services/admin-campaign-inquiries.service", () => ({
  adminCampaignInquiriesService: { list: vi.fn(), get: vi.fn(), updateStatus: vi.fn() },
}));

const mockedService = vi.mocked(adminCampaignInquiriesService);

function inquiry(overrides: Partial<AdminCampaignInquiryListItem> = {}): AdminCampaignInquiryListItem {
  return {
    id: "inq-1",
    contactName: "Jordan Lee",
    email: "jordan@example.com",
    companyName: "Nexora Protocol",
    website: "https://nexora.xyz",
    objective: "Grow mainnet liquidity",
    budgetRange: "$5,000 – $15,000",
    details: "Need creators covering DeFi and NFT audiences.",
    status: "NEW",
    adminNotes: null,
    reviewedByUserId: null,
    reviewedAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    isPossibleDuplicate: false,
    ...overrides,
  };
}

function page(
  items: AdminCampaignInquiryListItem[],
  overrides: Partial<PaginatedResult<AdminCampaignInquiryListItem>> = {},
): PaginatedResult<AdminCampaignInquiryListItem> {
  return { items, page: 1, pageSize: 20, total: items.length, totalPages: 1, ...overrides };
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/app/admin/inquiries"]}>
      <Routes>
        <Route path="/app/admin/inquiries" element={<AdminInquiriesPage />} />
        <Route path="/app/admin/inquiries/:id" element={<div>Detail route reached</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedService.list.mockReset();
});

describe("AdminInquiriesPage: loading and rendering", () => {
  it("shows a loading skeleton before the first response resolves", () => {
    mockedService.list.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderPage();

    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
    expect(screen.queryByText("Jordan Lee")).not.toBeInTheDocument();
  });

  it("renders the heading and a description that never promises a response time", () => {
    mockedService.list.mockResolvedValueOnce(page([]));
    renderPage();

    expect(screen.getByText("Campaign Inquiries")).toBeInTheDocument();
    expect(screen.queryByText(/business days?/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/contacted/i)).not.toBeInTheDocument();
  });

  it("renders contact name, company, email, budget range, status, and submission date for each inquiry", async () => {
    mockedService.list.mockResolvedValueOnce(page([inquiry()]));
    renderPage();

    expect(await screen.findByText("Jordan Lee")).toBeInTheDocument();
    expect(screen.getByText(/Nexora Protocol/)).toBeInTheDocument();
    expect(screen.getByText(/jordan@example\.com/)).toBeInTheDocument();
    expect(screen.getByText("$5,000 – $15,000")).toBeInTheDocument();
    expect(screen.getByText("New")).toBeInTheDocument();
    expect(screen.getByText(/Submitted/)).toBeInTheDocument();
    // Table-level row never renders the full free-text details.
    expect(screen.queryByText("Need creators covering DeFi and NFT audiences.")).not.toBeInTheDocument();
  });

  it("shows the possible-duplicate indicator only for flagged inquiries", async () => {
    mockedService.list.mockResolvedValueOnce(
      page([
        inquiry({ id: "dup-1", contactName: "Dup One", isPossibleDuplicate: true }),
        inquiry({ id: "no-dup", contactName: "Not Duplicated", isPossibleDuplicate: false }),
      ]),
    );
    renderPage();

    await screen.findByText("Dup One");
    expect(screen.getAllByText("Possible duplicate")).toHaveLength(1);
  });

  it("shows the honest zero-data empty state when no inquiries have ever been submitted", async () => {
    mockedService.list.mockResolvedValueOnce(page([]));
    renderPage();

    expect(await screen.findByText("No campaign inquiries have been submitted yet")).toBeInTheDocument();
  });

  it("distinguishes a filtered empty result from the genuinely empty system state", async () => {
    const user = userEvent.setup();
    mockedService.list.mockResolvedValueOnce(page([inquiry()]));
    renderPage();
    await screen.findByText("Jordan Lee");

    // user.type() fires one change event per character, each triggering a
    // refetch — a persistent mock (not *Once) is needed so every
    // intermediate keystroke resolves, not just the first.
    mockedService.list.mockResolvedValue(page([]));
    await user.type(screen.getByLabelText("Search inquiries"), "nobody-matches-this");

    expect(await screen.findByText("No inquiries match that search or filter")).toBeInTheDocument();
    expect(screen.queryByText("No campaign inquiries have been submitted yet")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /clear filters/i })).toBeInTheDocument();
  });

  it("clicking a row navigates to its detail route", async () => {
    const user = userEvent.setup();
    mockedService.list.mockResolvedValueOnce(page([inquiry()]));
    renderPage();
    await user.click(await screen.findByText("Jordan Lee"));

    expect(await screen.findByText("Detail route reached")).toBeInTheDocument();
  });
});

describe("AdminInquiriesPage: search", () => {
  it("searches using the backend's search parameter and resets to page 1", async () => {
    const user = userEvent.setup();
    mockedService.list.mockResolvedValueOnce(page([inquiry()], { totalPages: 3 }));
    renderPage();
    await screen.findByText("Jordan Lee");

    mockedService.list.mockResolvedValueOnce(page([inquiry()]));
    await user.click(screen.getByRole("button", { name: /next/i }));
    await waitFor(() => expect(mockedService.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));

    // Persistent mock — every keystroke's own change-triggered refetch
    // needs to resolve, not just the first.
    mockedService.list.mockResolvedValue(page([inquiry()]));
    await user.type(screen.getByLabelText("Search inquiries"), "Nexora");

    await waitFor(() =>
      expect(mockedService.list).toHaveBeenLastCalledWith({ search: "Nexora", status: undefined, page: 1, pageSize: 20 }),
    );
  });
});

describe("AdminInquiriesPage: status filter", () => {
  it("filters using the exact backend enum values and resets to page 1", async () => {
    const user = userEvent.setup();
    mockedService.list.mockResolvedValueOnce(page([inquiry()], { totalPages: 3 }));
    renderPage();
    await screen.findByText("Jordan Lee");

    mockedService.list.mockResolvedValueOnce(page([inquiry()]));
    await user.click(screen.getByRole("button", { name: /next/i }));
    await waitFor(() => expect(mockedService.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));

    mockedService.list.mockResolvedValueOnce(page([inquiry({ status: "CONTACTED" })]));
    await user.click(screen.getByLabelText("Filter by status"));
    await user.click(await screen.findByRole("option", { name: "Contacted" }));

    await waitFor(() =>
      expect(mockedService.list).toHaveBeenLastCalledWith({ search: undefined, status: "CONTACTED", page: 1, pageSize: 20 }),
    );
  });
});

describe("AdminInquiriesPage: pagination", () => {
  it("requests the next page and displays current/total page metadata", async () => {
    const user = userEvent.setup();
    mockedService.list.mockResolvedValueOnce(page([inquiry()], { page: 1, totalPages: 3 }));
    renderPage();
    await screen.findByText("Jordan Lee");
    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();

    mockedService.list.mockResolvedValueOnce(page([inquiry({ id: "inq-2" })], { page: 2, totalPages: 3 }));
    await user.click(screen.getByRole("button", { name: /next/i }));

    await waitFor(() => expect(screen.getByText("Page 2 of 3")).toBeInTheDocument());
  });

  it("never fetches more than one page's worth at a time", async () => {
    mockedService.list.mockResolvedValueOnce(page([inquiry()], { totalPages: 5 }));
    renderPage();
    await screen.findByText("Jordan Lee");

    expect(mockedService.list).toHaveBeenCalledWith(expect.objectContaining({ pageSize: 20 }));
  });
});

describe("AdminInquiriesPage: load failure handling", () => {
  it("shows a retry-able error state, not an empty list, when the initial load fails", async () => {
    mockedService.list.mockRejectedValueOnce(new Error("network down"));
    renderPage();

    expect(await screen.findByText("Couldn't load inquiries")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText("No campaign inquiries have been submitted yet")).not.toBeInTheDocument();
  });

  it("retry re-calls the request and renders results on success", async () => {
    const user = userEvent.setup();
    mockedService.list.mockRejectedValueOnce(new Error("down"));
    renderPage();
    await screen.findByText("Couldn't load inquiries");

    mockedService.list.mockResolvedValueOnce(page([inquiry()]));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Jordan Lee")).toBeInTheDocument());
  });

  it("a subsequent (filter-triggered) failure keeps showing the previously loaded inquiries, with an inline retry banner", async () => {
    const user = userEvent.setup();
    mockedService.list.mockResolvedValueOnce(page([inquiry()]));
    renderPage();
    await screen.findByText("Jordan Lee");

    mockedService.list.mockRejectedValueOnce(new Error("network blip"));
    await user.type(screen.getByLabelText("Search inquiries"), "x");

    expect(await screen.findByText(/couldn't refresh inquiries/i)).toBeInTheDocument();
    expect(screen.getByText("Jordan Lee")).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load inquiries")).not.toBeInTheDocument();
  });
});
