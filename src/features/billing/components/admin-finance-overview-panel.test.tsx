import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AdminFinanceOverviewPanel } from "./admin-finance-overview-panel";
import { adminBillingService } from "@/services/admin-billing.service";
import type { FinanceOverview } from "@/types/billing";

vi.mock("@/services/admin-billing.service", () => ({
  adminBillingService: { overview: vi.fn() },
}));

const mockedService = vi.mocked(adminBillingService);

function overview(overrides: Partial<FinanceOverview> = {}): FinanceOverview {
  return {
    byCurrency: [],
    overdueInvoiceCount: 0,
    awaitingVerificationCount: 0,
    recentInvoices: [],
    recentPayments: [],
    ...overrides,
  };
}

function renderPanel() {
  return render(
    <MemoryRouter>
      <AdminFinanceOverviewPanel />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedService.overview.mockReset();
});

describe("AdminFinanceOverviewPanel: loading", () => {
  it("shows a loading spinner (not a blank panel) before the overview request resolves", () => {
    mockedService.overview.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderPanel();

    expect(container.querySelector(".animate-spin")).toBeInTheDocument();
    expect(screen.queryByText("Overdue invoices")).not.toBeInTheDocument();
  });
});

describe("AdminFinanceOverviewPanel: reliability (error/retry)", () => {
  it("shows a retry-able error state (not a blank panel) when the initial load fails", async () => {
    mockedService.overview.mockRejectedValueOnce(new Error("network down"));
    renderPanel();

    expect(await screen.findByText("Couldn't load the finance overview")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText("Overdue invoices")).not.toBeInTheDocument();
    // Never a raw error message or stack trace.
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("retry re-calls the overview request and restores the normal panel on success", async () => {
    const user = userEvent.setup();
    mockedService.overview.mockRejectedValueOnce(new Error("network down"));
    renderPanel();
    await screen.findByText("Couldn't load the finance overview");

    mockedService.overview.mockResolvedValueOnce({ stats: overview({ overdueInvoiceCount: 4 }) });
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Overdue invoices")).toBeInTheDocument());
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(mockedService.overview).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedService.overview.mockRejectedValueOnce(new Error("first failure"));
    renderPanel();
    await screen.findByText("Couldn't load the finance overview");

    mockedService.overview.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedService.overview).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load the finance overview")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("never leaves a stuck spinner after a failed load settles", async () => {
    mockedService.overview.mockRejectedValueOnce(new Error("network down"));
    renderPanel();

    await screen.findByText("Couldn't load the finance overview");
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });
});

describe("AdminFinanceOverviewPanel: stat tiles", () => {
  it("renders overdue, awaiting-verification, currency, and recent-payment counts", async () => {
    mockedService.overview.mockResolvedValueOnce({
      stats: overview({
        overdueInvoiceCount: 3,
        awaitingVerificationCount: 7,
        byCurrency: [{ currency: "USD", invoicedCents: 100, receivedCents: 50, outstandingCents: 50 }],
        recentPayments: [
          {
            id: "p1",
            amountCents: 1000,
            currency: "USD",
            receivedAt: "2026-01-01T00:00:00.000Z",
            recordedDirectly: false,
            invoice: { invoiceNumber: "INV-1", brand: { companyName: "Acme" } },
          },
        ],
      }),
    });
    renderPanel();

    expect(await screen.findByText("Overdue invoices")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("Awaiting verification")).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
    expect(screen.getByText("Currencies in use")).toBeInTheDocument();
    expect(screen.getByText("Recent payments")).toBeInTheDocument();
    // "1" appears for both currencies-in-use and recent-payments counts.
    expect(screen.getAllByText("1")).toHaveLength(2);
  });

  it("renders zero counts when nothing is outstanding or awaiting review", async () => {
    mockedService.overview.mockResolvedValueOnce({ stats: overview() });
    renderPanel();

    await screen.findByText("Overdue invoices");
    expect(screen.getAllByText("0")).toHaveLength(4);
  });
});

describe("AdminFinanceOverviewPanel: totals by currency", () => {
  it("shows the totals-by-currency card with invoiced/received/outstanding amounts formatted per currency", async () => {
    mockedService.overview.mockResolvedValueOnce({
      stats: overview({
        byCurrency: [
          { currency: "USD", invoicedCents: 150000, receivedCents: 100000, outstandingCents: 50000 },
          { currency: "EUR", invoicedCents: 20000, receivedCents: 0, outstandingCents: 20000 },
        ],
      }),
    });
    renderPanel();

    expect(await screen.findByText("Totals by currency")).toBeInTheDocument();
    expect(screen.getByText("USD")).toBeInTheDocument();
    expect(screen.getByText("Invoiced $1,500.00 · Received $1,000.00 · Outstanding $500.00")).toBeInTheDocument();
    expect(screen.getByText("EUR")).toBeInTheDocument();
    expect(screen.getByText("Invoiced €200.00 · Received €0.00 · Outstanding €200.00")).toBeInTheDocument();
  });

  it("omits the totals-by-currency card entirely when byCurrency is empty", async () => {
    mockedService.overview.mockResolvedValueOnce({ stats: overview({ byCurrency: [] }) });
    renderPanel();

    await screen.findByText("Overdue invoices");
    expect(screen.queryByText("Totals by currency")).not.toBeInTheDocument();
  });
});

describe("AdminFinanceOverviewPanel: recent invoices", () => {
  it("shows the empty state when there are no recent invoices", async () => {
    mockedService.overview.mockResolvedValueOnce({ stats: overview({ recentInvoices: [] }) });
    renderPanel();

    expect(await screen.findByText("No invoices yet.")).toBeInTheDocument();
  });

  it("lists recent invoices with invoice number, brand name, formatted amount, and a link to the invoice detail page", async () => {
    mockedService.overview.mockResolvedValueOnce({
      stats: overview({
        recentInvoices: [
          {
            id: "inv-1",
            invoiceNumber: "INV-2026-0001",
            status: "UNPAID",
            totalAmountCents: 75000,
            currency: "USD",
            brand: { companyName: "Acme Co" },
          },
        ],
      }),
    });
    renderPanel();

    const link = await screen.findByText("INV-2026-0001 · Acme Co");
    expect(link.closest("a")).toHaveAttribute("href", "/app/admin/billing/inv-1");
    expect(screen.getByText("$750.00")).toBeInTheDocument();
  });
});

describe("AdminFinanceOverviewPanel: recent payments", () => {
  it("shows the empty state when there are no recent payments", async () => {
    mockedService.overview.mockResolvedValueOnce({ stats: overview({ recentPayments: [] }) });
    renderPanel();

    expect(await screen.findByText("No payments recorded yet.")).toBeInTheDocument();
  });

  it("lists recent payments with invoice number, brand name, formatted amount, and date", async () => {
    mockedService.overview.mockResolvedValueOnce({
      stats: overview({
        recentPayments: [
          {
            id: "p1",
            amountCents: 25000,
            currency: "USD",
            receivedAt: "2026-03-15T00:00:00.000Z",
            recordedDirectly: false,
            invoice: { invoiceNumber: "INV-2026-0002", brand: { companyName: "Globex" } },
          },
        ],
      }),
    });
    renderPanel();

    expect(await screen.findByText("INV-2026-0002 · Globex")).toBeInTheDocument();
    expect(screen.getByText("$250.00 · Mar 15, 2026")).toBeInTheDocument();
  });

  it("flags a directly-recorded payment with a (recorded directly) suffix", async () => {
    mockedService.overview.mockResolvedValueOnce({
      stats: overview({
        recentPayments: [
          {
            id: "p2",
            amountCents: 10000,
            currency: "USD",
            receivedAt: "2026-03-15T00:00:00.000Z",
            recordedDirectly: true,
            invoice: { invoiceNumber: "INV-2026-0003", brand: { companyName: "Initech" } },
          },
        ],
      }),
    });
    renderPanel();

    expect(await screen.findByText("INV-2026-0003 · Initech (recorded directly)")).toBeInTheDocument();
  });

  it("does not append the (recorded directly) suffix for a normal verified payment", async () => {
    mockedService.overview.mockResolvedValueOnce({
      stats: overview({
        recentPayments: [
          {
            id: "p3",
            amountCents: 10000,
            currency: "USD",
            receivedAt: "2026-03-15T00:00:00.000Z",
            recordedDirectly: false,
            invoice: { invoiceNumber: "INV-2026-0004", brand: { companyName: "Umbrella" } },
          },
        ],
      }),
    });
    renderPanel();

    expect(await screen.findByText("INV-2026-0004 · Umbrella")).toBeInTheDocument();
    expect(screen.queryByText(/recorded directly/)).not.toBeInTheDocument();
  });
});
