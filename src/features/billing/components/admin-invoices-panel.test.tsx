import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AdminInvoicesPanel } from "./admin-invoices-panel";
import { adminBillingService } from "@/services/admin-billing.service";
import { APP_ROUTES } from "@/constants/app-routes";
import type { Invoice, InvoiceStatus } from "@/types/billing";
import type { PaginatedResult } from "@/types/campaign-management";

vi.mock("@/services/admin-billing.service", () => ({
  adminBillingService: { list: vi.fn() },
}));

const mockedService = vi.mocked(adminBillingService);

function invoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: "inv-1",
    invoiceNumber: "INV-2026-0001",
    brandId: "brand-1",
    campaignId: null,
    currency: "USD",
    totalAmountCents: 150_000,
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
    outstandingCents: 150_000,
    effectiveStatus: "UNPAID",
    brand: { id: "brand-1", companyName: "Acme Co" },
    campaign: null,
    ...overrides,
  };
}

function page(items: Invoice[], overrides: Partial<PaginatedResult<Invoice>> = {}): PaginatedResult<Invoice> {
  return { items, page: 1, pageSize: 10, total: items.length, totalPages: 1, ...overrides };
}

function renderPanel() {
  return render(
    <MemoryRouter>
      <AdminInvoicesPanel />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedService.list.mockReset();
});

describe("AdminInvoicesPanel: loading", () => {
  it("shows the skeleton while the initial request is pending", () => {
    mockedService.list.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderPanel();

    expect(container.querySelectorAll(".animate-pulse").length).toBeGreaterThan(0);
    expect(screen.queryByText("No invoices yet")).not.toBeInTheDocument();
  });
});

describe("AdminInvoicesPanel: successful rendering", () => {
  it("renders an invoice's number, status, brand, created date, amount, and outstanding balance", async () => {
    mockedService.list.mockResolvedValueOnce(page([invoice()]));
    renderPanel();

    expect(await screen.findByText("INV-2026-0001")).toBeInTheDocument();
    expect(screen.getByText("Unpaid")).toBeInTheDocument();
    expect(screen.getByText(/Acme Co/)).toBeInTheDocument();
    expect(screen.getByText(/Created/)).toBeInTheDocument();
    expect(screen.getByText("$1,500.00")).toBeInTheDocument();
    expect(screen.getByText("$1,500.00 outstanding")).toBeInTheDocument();
  });

  it("falls back to an em dash when an invoice has no brand loaded", async () => {
    mockedService.list.mockResolvedValueOnce(page([invoice({ brand: undefined })]));
    renderPanel();

    await screen.findByText("INV-2026-0001");
    // Brand and the "Created" date are now separate table columns rather
    // than one combined caption string, so each is checked independently.
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText(/Created/)).toBeInTheDocument();
  });

  it("never shows an outstanding-balance line for a DRAFT invoice even if outstandingCents is positive", async () => {
    mockedService.list.mockResolvedValueOnce(
      page([invoice({ status: "DRAFT", effectiveStatus: "DRAFT", outstandingCents: 150_000 })]),
    );
    renderPanel();

    await screen.findByText("INV-2026-0001");
    expect(screen.queryByText(/outstanding/)).not.toBeInTheDocument();
  });

  it("omits the outstanding-balance line once outstandingCents reaches zero", async () => {
    mockedService.list.mockResolvedValueOnce(page([invoice({ outstandingCents: 0 })]));
    renderPanel();

    await screen.findByText("INV-2026-0001");
    expect(screen.queryByText(/outstanding/)).not.toBeInTheDocument();
  });

  it("links each invoice row to its admin detail page", async () => {
    mockedService.list.mockResolvedValueOnce(page([invoice({ id: "inv-42" })]));
    renderPanel();

    const link = (await screen.findByText("INV-2026-0001")).closest("a");
    expect(link).toHaveAttribute("href", APP_ROUTES.admin.billingInvoiceDetail("inv-42"));
  });

  it("shows a 'New invoice' link pointing at the create page", async () => {
    mockedService.list.mockResolvedValueOnce(page([]));
    renderPanel();

    await screen.findByText("No invoices yet");
    const link = screen.getByRole("link", { name: /new invoice/i });
    expect(link).toHaveAttribute("href", APP_ROUTES.admin.billingNew);
  });

  it("shows the empty state when no invoices match the current filters", async () => {
    mockedService.list.mockResolvedValueOnce(page([]));
    renderPanel();

    expect(await screen.findByText("No invoices yet")).toBeInTheDocument();
  });
});

describe("AdminInvoicesPanel: statuses and badges", () => {
  const CASES: Array<{ status: InvoiceStatus; label: string }> = [
    { status: "DRAFT", label: "Draft" },
    { status: "UNPAID", label: "Unpaid" },
    { status: "PARTIALLY_PAID", label: "Partially paid" },
    { status: "PAID", label: "Paid" },
    { status: "VOID", label: "Void" },
  ];

  for (const { status, label } of CASES) {
    it(`renders the "${label}" badge for a ${status} invoice`, async () => {
      mockedService.list.mockResolvedValueOnce(page([invoice({ status, effectiveStatus: status })]));
      renderPanel();

      expect(await screen.findByText(label)).toBeInTheDocument();
    });
  }

  it("renders the computed 'Overdue' badge via effectiveStatus even though it is never a stored status value", async () => {
    mockedService.list.mockResolvedValueOnce(page([invoice({ status: "UNPAID", effectiveStatus: "OVERDUE" })]));
    renderPanel();

    expect(await screen.findByText("Overdue")).toBeInTheDocument();
  });
});

describe("AdminInvoicesPanel: search, filter, and pagination parameters", () => {
  it("loads with no filters, page 1, and pageSize 10 on first mount", async () => {
    mockedService.list.mockResolvedValueOnce(page([]));
    renderPanel();

    await screen.findByText("No invoices yet");
    expect(mockedService.list).toHaveBeenCalledWith({ search: undefined, status: undefined, page: 1, pageSize: 10 });
  });

  it("typing a search term sends it as the search parameter and resets to page 1", async () => {
    const user = userEvent.setup();
    mockedService.list.mockResolvedValue(page([]));
    renderPanel();
    await screen.findByText("No invoices yet");

    await user.type(screen.getByPlaceholderText(/search invoice number/i), "INV-2026");

    await waitFor(() =>
      expect(mockedService.list).toHaveBeenLastCalledWith(expect.objectContaining({ search: "INV-2026", page: 1 })),
    );
  });

  it("selecting a status filter sends it as the status parameter", async () => {
    const user = userEvent.setup();
    mockedService.list.mockResolvedValueOnce(page([]));
    renderPanel();
    await screen.findByText("No invoices yet");

    mockedService.list.mockResolvedValueOnce(page([]));
    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "PAID" }));

    await waitFor(() => expect(mockedService.list).toHaveBeenLastCalledWith(expect.objectContaining({ status: "PAID" })));
  });

  it("resets to page 1 whenever the status filter changes while on a later page", async () => {
    const user = userEvent.setup();
    mockedService.list.mockResolvedValueOnce(page([invoice()], { page: 1, totalPages: 2, total: 11 }));
    renderPanel();
    await screen.findByText("INV-2026-0001");

    mockedService.list.mockResolvedValueOnce(
      page([invoice({ id: "inv-2", invoiceNumber: "INV-2026-0002" })], { page: 2, totalPages: 2, total: 11 }),
    );
    await user.click(screen.getByRole("button", { name: /next/i }));
    await waitFor(() => expect(mockedService.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
    await screen.findByText("INV-2026-0002");

    mockedService.list.mockResolvedValueOnce(page([]));
    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "PAID" }));

    await waitFor(() =>
      expect(mockedService.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, status: "PAID" })),
    );
  });

  it("changing page sends the new page number while preserving the current search term", async () => {
    const user = userEvent.setup();
    mockedService.list.mockResolvedValueOnce(page([invoice()], { page: 1, totalPages: 2, total: 11 }));
    renderPanel();
    await screen.findByText("INV-2026-0001");

    mockedService.list.mockResolvedValueOnce(
      page([invoice({ id: "inv-2", invoiceNumber: "INV-2026-0002" })], { page: 2, totalPages: 2, total: 11 }),
    );
    await user.click(screen.getByRole("button", { name: /next/i }));

    await waitFor(() => expect(screen.getByText("INV-2026-0002")).toBeInTheDocument());
    expect(mockedService.list).toHaveBeenLastCalledWith({ search: undefined, status: undefined, page: 2, pageSize: 10 });
  });
});

describe("AdminInvoicesPanel: reliability (error/retry)", () => {
  it("shows a retry-able error state (not a stuck skeleton or plain empty list) when the initial load fails", async () => {
    mockedService.list.mockRejectedValueOnce(new Error("network down"));
    renderPanel();

    expect(await screen.findByText("Couldn't load invoices")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText("No invoices yet")).not.toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("retry re-calls the list request with the current filters and restores the list on success", async () => {
    const user = userEvent.setup();
    mockedService.list.mockRejectedValueOnce(new Error("network down"));
    renderPanel();
    await screen.findByText("Couldn't load invoices");

    mockedService.list.mockResolvedValueOnce(page([invoice()]));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("INV-2026-0001")).toBeInTheDocument());
    expect(mockedService.list).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedService.list.mockRejectedValueOnce(new Error("first failure"));
    renderPanel();
    await screen.findByText("Couldn't load invoices");

    mockedService.list.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedService.list).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load invoices")).toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });

  it("never leaves a stuck skeleton/spinner once a failed initial load settles", async () => {
    mockedService.list.mockRejectedValueOnce(new Error("network down"));
    renderPanel();

    await screen.findByText("Couldn't load invoices");
    expect(document.querySelector(".animate-pulse")).not.toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });

  it("a page-change request failure preserves the previously displayed invoices and shows an inline error with a working retry", async () => {
    const user = userEvent.setup();
    mockedService.list.mockResolvedValueOnce(page([invoice()], { page: 1, totalPages: 2, total: 11 }));
    renderPanel();
    await screen.findByText("INV-2026-0001");

    mockedService.list.mockRejectedValueOnce(new Error("network down"));
    await user.click(screen.getByRole("button", { name: /next/i }));

    await waitFor(() => expect(screen.getByText(/Couldn't refresh invoices/i)).toBeInTheDocument());
    // The previously loaded row is still visible — not wiped out by the failed page-2 fetch.
    expect(screen.getByText("INV-2026-0001")).toBeInTheDocument();

    mockedService.list.mockResolvedValueOnce(
      page([invoice({ id: "inv-2", invoiceNumber: "INV-2026-0002" })], { page: 2, totalPages: 2, total: 11 }),
    );
    await user.click(screen.getAllByRole("button", { name: /^retry$/i })[0]);

    await waitFor(() => expect(screen.getByText("INV-2026-0002")).toBeInTheDocument());
    expect(screen.queryByText(/Couldn't refresh invoices/i)).not.toBeInTheDocument();
  });
});
