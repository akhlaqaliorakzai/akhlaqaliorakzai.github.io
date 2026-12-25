import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import BrandBillingPage from "./brand-billing-page";
import { brandBillingService } from "@/services/brand-billing.service";
import type { BrandBillingOverview, Invoice } from "@/types/billing";
import type { PaginatedResult } from "@/types/campaign-management";

vi.mock("@/services/brand-billing.service", () => ({
  brandBillingService: { overview: vi.fn(), list: vi.fn() },
}));

const mockedService = vi.mocked(brandBillingService);

function overview(overrides: Partial<BrandBillingOverview> = {}): BrandBillingOverview {
  return {
    byCurrency: [],
    overdueInvoiceCount: 0,
    awaitingVerificationCount: 0,
    ...overrides,
  };
}

function invoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: "inv-1",
    invoiceNumber: "INV-2026-0001",
    brandId: "brand-1",
    campaignId: null,
    currency: "USD",
    totalAmountCents: 50000,
    description: null,
    status: "UNPAID",
    issueDate: "2026-02-01T00:00:00.000Z",
    dueDate: null,
    issuedAt: "2026-02-01T00:00:00.000Z",
    voidedAt: null,
    voidReason: null,
    supersedesInvoiceId: null,
    createdByUserId: "admin-1",
    createdAt: "2026-02-01T00:00:00.000Z",
    updatedAt: "2026-02-01T00:00:00.000Z",
    amountPaidCents: 0,
    outstandingCents: 50000,
    effectiveStatus: "UNPAID",
    campaign: null,
    ...overrides,
  };
}

function page(items: Invoice[]): PaginatedResult<Invoice> {
  return { items, page: 1, pageSize: 10, total: items.length, totalPages: 1 };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <BrandBillingPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedService.overview.mockReset();
  mockedService.list.mockReset();
  mockedService.list.mockResolvedValue(page([]));
});

describe("BrandBillingPage: loading", () => {
  it("shows a loading spinner (not a blank page) before the overview request resolves", () => {
    mockedService.overview.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderPage();

    expect(container.querySelector(".animate-spin")).toBeInTheDocument();
    expect(screen.queryByText("Billing")).not.toBeInTheDocument();
  });
});

describe("BrandBillingPage: successful rendering", () => {
  it("renders overdue/awaiting-verification counts and a per-currency outstanding balance", async () => {
    mockedService.overview.mockResolvedValueOnce({
      stats: overview({
        overdueInvoiceCount: 2,
        awaitingVerificationCount: 1,
        byCurrency: [{ currency: "USD", invoicedCents: 100000, receivedCents: 40000, outstandingCents: 60000 }],
      }),
    });
    renderPage();

    expect(await screen.findByText("Billing")).toBeInTheDocument();
    expect(screen.getByText("Overdue invoices")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("Awaiting verification")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(screen.getByText("Outstanding (USD)")).toBeInTheDocument();
    expect(screen.getByText("$600.00")).toBeInTheDocument();
  });

  it("shows an em dash for outstanding balance when no currency totals exist yet", async () => {
    mockedService.overview.mockResolvedValueOnce({ stats: overview({ byCurrency: [] }) });
    renderPage();

    await screen.findByText("Billing");
    expect(screen.getByText("Outstanding balance")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("shows a zero-balance message when every currency's outstanding total is zero", async () => {
    mockedService.overview.mockResolvedValueOnce({
      stats: overview({ byCurrency: [{ currency: "USD", invoicedCents: 100000, receivedCents: 100000, outstandingCents: 0 }] }),
    });
    renderPage();

    expect(await screen.findByText("You have no outstanding balance.")).toBeInTheDocument();
  });

  it("lists invoices from the separate paginated list request with amount and outstanding balance", async () => {
    mockedService.overview.mockResolvedValueOnce({ stats: overview() });
    mockedService.list.mockReset();
    mockedService.list.mockResolvedValue(page([invoice()]));
    renderPage();

    expect(await screen.findByText("INV-2026-0001")).toBeInTheDocument();
    expect(screen.getByText("$500.00")).toBeInTheDocument();
    expect(screen.getByText("$500.00 outstanding")).toBeInTheDocument();
  });

  it("shows the empty state when there are no invoices", async () => {
    mockedService.overview.mockResolvedValueOnce({ stats: overview() });
    renderPage();

    expect(await screen.findByText("No invoices yet")).toBeInTheDocument();
  });
});

describe("BrandBillingPage: invoice-list loading", () => {
  it("shows the skeleton while the initial invoice-list request is pending", async () => {
    mockedService.overview.mockResolvedValueOnce({ stats: overview() });
    mockedService.list.mockReset();
    mockedService.list.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderPage();

    await screen.findByText("Billing");
    expect(container.querySelectorAll(".animate-pulse").length).toBeGreaterThan(0);
    expect(screen.queryByText("No invoices yet")).not.toBeInTheDocument();
  });
});

describe("BrandBillingPage: invoice-list reliability (error/retry)", () => {
  it("shows a retry-able error state (not a stuck skeleton or a plain empty list) when the initial invoice-list request fails", async () => {
    mockedService.overview.mockResolvedValueOnce({ stats: overview() });
    mockedService.list.mockReset();
    mockedService.list.mockRejectedValueOnce(new Error("network down"));
    renderPage();

    await screen.findByText("Billing");
    expect(await screen.findByText("Couldn't load invoices")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText("No invoices yet")).not.toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("retry repeats the invoice-list request with the current page and page size and restores the list on success", async () => {
    const user = userEvent.setup();
    mockedService.overview.mockResolvedValueOnce({ stats: overview() });
    mockedService.list.mockReset();
    mockedService.list.mockRejectedValueOnce(new Error("network down"));
    renderPage();
    await screen.findByText("Couldn't load invoices");

    mockedService.list.mockResolvedValueOnce(page([invoice()]));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("INV-2026-0001")).toBeInTheDocument());
    expect(mockedService.list).toHaveBeenCalledTimes(2);
    expect(mockedService.list).toHaveBeenLastCalledWith({ search: undefined, status: undefined, page: 1, pageSize: 10 });
  });

  it("a second failed invoice-list retry keeps showing the retry-able error state, never a stuck skeleton", async () => {
    const user = userEvent.setup();
    mockedService.overview.mockResolvedValueOnce({ stats: overview() });
    mockedService.list.mockReset();
    mockedService.list.mockRejectedValueOnce(new Error("first failure"));
    renderPage();
    await screen.findByText("Couldn't load invoices");

    mockedService.list.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedService.list).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load invoices")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("a page-change request failure preserves the previously displayed invoices and shows an inline error with a working retry", async () => {
    const user = userEvent.setup();
    mockedService.overview.mockResolvedValueOnce({ stats: overview() });
    mockedService.list.mockReset();
    mockedService.list.mockResolvedValueOnce({
      items: [invoice()],
      page: 1,
      pageSize: 10,
      total: 20,
      totalPages: 2,
    });
    renderPage();
    await screen.findByText("INV-2026-0001");

    mockedService.list.mockRejectedValueOnce(new Error("network down"));
    await user.click(screen.getByRole("button", { name: /next/i }));

    await waitFor(() => expect(screen.getByText(/Couldn't refresh invoices/i)).toBeInTheDocument());
    // The previously loaded row is still visible — not wiped out by the failed page-2 fetch.
    expect(screen.getByText("INV-2026-0001")).toBeInTheDocument();

    mockedService.list.mockResolvedValueOnce(page([invoice({ id: "inv-2", invoiceNumber: "INV-2026-0002" })]));
    await user.click(screen.getAllByRole("button", { name: /^retry$/i })[0]);

    await waitFor(() => expect(screen.getByText("INV-2026-0002")).toBeInTheDocument());
    expect(screen.queryByText(/Couldn't refresh invoices/i)).not.toBeInTheDocument();
  });

  it("invoice-list errors never leave a stuck skeleton/spinner once the failed load settles", async () => {
    mockedService.overview.mockResolvedValueOnce({ stats: overview() });
    mockedService.list.mockReset();
    mockedService.list.mockRejectedValueOnce(new Error("network down"));
    renderPage();

    await screen.findByText("Couldn't load invoices");
    expect(document.querySelector(".animate-pulse")).not.toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });

  it("an invoice-list failure has no effect on the overview statistics already rendered", async () => {
    mockedService.overview.mockResolvedValueOnce({ stats: overview({ overdueInvoiceCount: 3 }) });
    mockedService.list.mockReset();
    mockedService.list.mockRejectedValueOnce(new Error("network down"));
    renderPage();

    await screen.findByText("Couldn't load invoices");
    expect(screen.getByText("Overdue invoices")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
  });

  it("retrying the overview after its own failure does not re-trigger or disturb the already-independent invoice-list request", async () => {
    const user = userEvent.setup();
    mockedService.overview.mockRejectedValueOnce(new Error("network down"));
    mockedService.list.mockResolvedValue(page([invoice()]));
    renderPage();
    await screen.findByText("Couldn't load billing overview");
    // The invoice-list effect has its own independent dependency array, so it
    // already fired once on mount regardless of the overview's failure.
    await waitFor(() => expect(mockedService.list).toHaveBeenCalledTimes(1));

    mockedService.overview.mockResolvedValueOnce({ stats: overview() });
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("INV-2026-0001")).toBeInTheDocument());
    // Overview's retry has no bearing on the invoice-list request — still exactly one call.
    expect(mockedService.list).toHaveBeenCalledTimes(1);
  });
});

describe("BrandBillingPage: reliability (error/retry)", () => {
  it("shows a retry-able error state (not a stuck spinner) when the initial overview load fails", async () => {
    mockedService.overview.mockRejectedValueOnce(new Error("network down"));
    renderPage();

    expect(await screen.findByText("Couldn't load billing overview")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText("Billing")).not.toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("retry re-calls the overview request and restores the normal page on success", async () => {
    const user = userEvent.setup();
    mockedService.overview.mockRejectedValueOnce(new Error("network down"));
    renderPage();
    await screen.findByText("Couldn't load billing overview");

    mockedService.overview.mockResolvedValueOnce({ stats: overview({ overdueInvoiceCount: 5 }) });
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Billing")).toBeInTheDocument());
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(mockedService.overview).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedService.overview.mockRejectedValueOnce(new Error("first failure"));
    renderPage();
    await screen.findByText("Couldn't load billing overview");

    mockedService.overview.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedService.overview).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load billing overview")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("never leaves a stuck spinner after a failed load settles", async () => {
    mockedService.overview.mockRejectedValueOnce(new Error("network down"));
    renderPage();

    await screen.findByText("Couldn't load billing overview");
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });
});
