import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AdminBillingDetailPage from "./admin-billing-detail-page";
import { adminBillingService } from "@/services/admin-billing.service";
import { ApiError } from "@/services/api-client";
import { APP_ROUTES } from "@/constants/app-routes";
import type { Invoice, InvoiceStatus } from "@/types/billing";
import type { PaginatedResult } from "@/types/campaign-management";
import type { PaymentSubmission } from "@/types/billing";

vi.mock("@/services/admin-billing.service", () => ({
  adminBillingService: {
    get: vi.fn(),
    issue: vi.fn(),
    void: vi.fn(),
    recordDirectPayment: vi.fn(),
    listSubmissions: vi.fn(),
    markUnderReview: vi.fn(),
    reject: vi.fn(),
    verify: vi.fn(),
    fetchEvidence: vi.fn(),
  },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockedService = vi.mocked(adminBillingService);

const INVOICE_ID = "11111111-1111-1111-1111-111111111111";

function invoiceFixture(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: INVOICE_ID,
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

function submissionsPage(items: PaymentSubmission[] = []): PaginatedResult<PaymentSubmission> {
  return { items, page: 1, pageSize: 50, total: items.length, totalPages: 1 };
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={[`/app/admin/billing/${INVOICE_ID}`]}>
      <Routes>
        <Route path="/app/admin/billing/:id" element={<AdminBillingDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedService.get.mockReset();
  mockedService.issue.mockReset();
  mockedService.void.mockReset();
  mockedService.recordDirectPayment.mockReset();
  mockedService.listSubmissions.mockReset().mockResolvedValue(submissionsPage());
});

describe("AdminBillingDetailPage: loading", () => {
  it("shows a loading spinner (not a blank page) before the request resolves", () => {
    mockedService.get.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderPage();

    expect(container.querySelector(".animate-spin")).toBeInTheDocument();
    expect(screen.queryByText("INV-2026-0001")).not.toBeInTheDocument();
  });
});

describe("AdminBillingDetailPage: successful rendering", () => {
  it("renders the invoice number, status badge, brand, and total/paid/outstanding amounts", async () => {
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ amountPaidCents: 50_000, outstandingCents: 100_000 }) });
    renderPage();

    expect(await screen.findByText("INV-2026-0001")).toBeInTheDocument();
    expect(screen.getByText("Unpaid")).toBeInTheDocument();
    expect(screen.getByText("Acme Co")).toBeInTheDocument();
    expect(screen.getByText("$1,500.00")).toBeInTheDocument();
    expect(screen.getByText("$500.00")).toBeInTheDocument();
    expect(screen.getByText("$1,000.00")).toBeInTheDocument();
  });

  it("renders the computed OVERDUE badge via effectiveStatus", async () => {
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ effectiveStatus: "OVERDUE" }) });
    renderPage();

    expect(await screen.findByText("Overdue")).toBeInTheDocument();
  });

  it("shows an em dash for issue/due dates when unset", async () => {
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ issueDate: null, dueDate: null }) });
    renderPage();

    await screen.findByText("INV-2026-0001");
    expect(screen.getAllByText("—")).toHaveLength(2);
  });

  it("renders itemized line items when present, instead of the flat-amount message", async () => {
    mockedService.get.mockResolvedValueOnce({
      invoice: invoiceFixture({
        lineItems: [{ id: "li-1", invoiceId: INVOICE_ID, description: "Sponsored post", quantity: 2, unitAmountCents: 50_000, totalAmountCents: 100_000, sortOrder: 0 }],
      }),
    });
    renderPage();

    expect(await screen.findByText("Sponsored post × 2")).toBeInTheDocument();
    expect(screen.queryByText("Flat amount — no itemized breakdown.")).not.toBeInTheDocument();
  });

  it("shows the flat-amount message when there are no line items", async () => {
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ lineItems: [] }) });
    renderPage();

    expect(await screen.findByText("Flat amount — no itemized breakdown.")).toBeInTheDocument();
  });

  it("renders the campaign block only when a campaign is attached", async () => {
    mockedService.get.mockResolvedValueOnce({
      invoice: invoiceFixture({ campaign: { id: "c-1", title: "Spring Launch" } }),
    });
    renderPage();

    expect(await screen.findByText("Spring Launch")).toBeInTheDocument();
  });

  it("renders the void reason only for a voided invoice", async () => {
    mockedService.get.mockResolvedValueOnce({
      invoice: invoiceFixture({ status: "VOID", effectiveStatus: "VOID", voidReason: "Duplicate invoice" }),
    });
    renderPage();

    expect(await screen.findByText("Duplicate invoice")).toBeInTheDocument();
    expect(screen.getByText("Voided")).toBeInTheDocument();
  });

  it("renders the embedded payment submissions panel", async () => {
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture() });
    renderPage();

    await screen.findByText("INV-2026-0001");
    expect(screen.getByText("Payment submissions")).toBeInTheDocument();
    await waitFor(() => expect(mockedService.listSubmissions).toHaveBeenCalledWith({ invoiceId: INVOICE_ID, status: undefined, pageSize: 50 }));
  });
});

describe("AdminBillingDetailPage: not-found vs. other failures", () => {
  it("shows the dead-end 'Invoice not found' message (no Retry) on a genuine 404", async () => {
    mockedService.get.mockRejectedValueOnce(new ApiError(404, "Invoice not found."));
    renderPage();

    expect(await screen.findByText("Invoice not found")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to billing/i })).toHaveAttribute("href", APP_ROUTES.admin.billing);
    expect(screen.queryByRole("button", { name: /retry/i })).not.toBeInTheDocument();
  });

  it("shows a retry-able error state (not the 'not found' message) on a non-404 failure", async () => {
    mockedService.get.mockRejectedValueOnce(new ApiError(500, "Internal error"));
    renderPage();

    expect(await screen.findByText("Couldn't load this invoice")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText("Invoice not found")).not.toBeInTheDocument();
  });

  it("retry re-calls the request and renders the invoice on success", async () => {
    const user = userEvent.setup();
    mockedService.get.mockRejectedValueOnce(new ApiError(500, "Internal error"));
    renderPage();
    await screen.findByText("Couldn't load this invoice");

    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture() });
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("INV-2026-0001")).toBeInTheDocument());
    expect(mockedService.get).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedService.get.mockRejectedValueOnce(new ApiError(500, "first failure"));
    renderPage();
    await screen.findByText("Couldn't load this invoice");

    mockedService.get.mockRejectedValueOnce(new ApiError(500, "second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedService.get).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load this invoice")).toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });
});

describe("AdminBillingDetailPage: action availability by status", () => {
  const CASES: Array<{ status: InvoiceStatus; issue: boolean; voidBtn: boolean; record: boolean }> = [
    { status: "DRAFT", issue: true, voidBtn: true, record: false },
    { status: "UNPAID", issue: false, voidBtn: true, record: true },
    { status: "PARTIALLY_PAID", issue: false, voidBtn: true, record: true },
    { status: "PAID", issue: false, voidBtn: true, record: false },
    { status: "VOID", issue: false, voidBtn: false, record: false },
  ];

  for (const { status, issue, voidBtn, record } of CASES) {
    it(`for a ${status} invoice: issue=${issue}, void=${voidBtn}, record payment=${record}`, async () => {
      mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ status, effectiveStatus: status }) });
      renderPage();
      await screen.findByText("INV-2026-0001");

      const issueQuery = screen.queryByRole("button", { name: /^issue invoice$/i });
      const voidQuery = screen.queryByRole("button", { name: /^void$/i });
      const recordQuery = screen.queryByRole("button", { name: /record payment received directly/i });
      if (issue) expect(issueQuery).toBeInTheDocument();
      else expect(issueQuery).not.toBeInTheDocument();
      if (voidBtn) expect(voidQuery).toBeInTheDocument();
      else expect(voidQuery).not.toBeInTheDocument();
      if (record) expect(recordQuery).toBeInTheDocument();
      else expect(recordQuery).not.toBeInTheDocument();
    });
  }
});

describe("AdminBillingDetailPage: issue invoice", () => {
  it("opens a confirmation dialog explaining the action before calling the service", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "DRAFT", effectiveStatus: "DRAFT" }) });
    renderPage();
    await screen.findByText("INV-2026-0001");

    await user.click(screen.getByRole("button", { name: /^issue invoice$/i }));

    expect(await screen.findByText("Issue this invoice?")).toBeInTheDocument();
    expect(mockedService.issue).not.toHaveBeenCalled();
  });

  it("canceling the confirmation dialog does not call the service", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "DRAFT", effectiveStatus: "DRAFT" }) });
    renderPage();
    await screen.findByText("INV-2026-0001");

    await user.click(screen.getByRole("button", { name: /^issue invoice$/i }));
    await screen.findByText("Issue this invoice?");
    await user.click(screen.getByRole("button", { name: /^cancel$/i }));

    expect(screen.queryByText("Issue this invoice?")).not.toBeInTheDocument();
    expect(mockedService.issue).not.toHaveBeenCalled();
  });

  it("confirming calls adminBillingService.issue with the invoice id and refreshes on success", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "DRAFT", effectiveStatus: "DRAFT" }) });
    mockedService.issue.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "DRAFT", effectiveStatus: "DRAFT" }) });
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "UNPAID", effectiveStatus: "UNPAID" }) });
    renderPage();
    await screen.findByText("INV-2026-0001");

    await user.click(screen.getByRole("button", { name: /^issue invoice$/i }));
    await screen.findByText("Issue this invoice?");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: /^issue invoice$/i }));

    await waitFor(() => expect(mockedService.issue).toHaveBeenCalledWith(INVOICE_ID));
    await waitFor(() => expect(screen.getByText("Unpaid")).toBeInTheDocument());
    expect(mockedService.get).toHaveBeenCalledTimes(2);
  });

  it("shows a success toast and closes the dialog on success", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "DRAFT", effectiveStatus: "DRAFT" }) });
    mockedService.issue.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "DRAFT", effectiveStatus: "DRAFT" }) });
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "UNPAID", effectiveStatus: "UNPAID" }) });
    renderPage();
    await screen.findByText("INV-2026-0001");

    await user.click(screen.getByRole("button", { name: /^issue invoice$/i }));
    await screen.findByText("Issue this invoice?");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: /^issue invoice$/i }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Invoice issued"));
    await waitFor(() => expect(screen.queryByText("Issue this invoice?")).not.toBeInTheDocument());
  });

  it("on failure shows an error toast, keeps the dialog open, and does not refresh", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "DRAFT", effectiveStatus: "DRAFT" }) });
    mockedService.issue.mockRejectedValueOnce(new ApiError(409, "Only a draft invoice can be issued."));
    renderPage();
    await screen.findByText("INV-2026-0001");

    await user.click(screen.getByRole("button", { name: /^issue invoice$/i }));
    await screen.findByText("Issue this invoice?");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: /^issue invoice$/i }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't issue invoice", { description: "Only a draft invoice can be issued." }),
    );
    expect(screen.getByText("Issue this invoice?")).toBeInTheDocument();
    expect(mockedService.get).toHaveBeenCalledTimes(1);
  });

  it("disables both dialog buttons and shows a spinner while issuing is in flight", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "DRAFT", effectiveStatus: "DRAFT" }) });
    mockedService.issue.mockReturnValueOnce(new Promise(() => {}));
    renderPage();
    await screen.findByText("INV-2026-0001");

    await user.click(screen.getByRole("button", { name: /^issue invoice$/i }));
    await screen.findByText("Issue this invoice?");
    const confirmButton = within(screen.getByRole("dialog")).getByRole("button", { name: /^issue invoice$/i });
    await user.click(confirmButton);

    await waitFor(() => expect(confirmButton).toBeDisabled());
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: /^cancel$/i })).toBeDisabled();
    expect(confirmButton.querySelector(".animate-spin")).toBeInTheDocument();
  });
});

describe("AdminBillingDetailPage: void invoice", () => {
  it("opens the void dialog with a reason field", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture() });
    renderPage();
    await screen.findByText("INV-2026-0001");

    await user.click(screen.getByRole("button", { name: /^void$/i }));

    expect(await screen.findByText("Void this invoice")).toBeInTheDocument();
    expect(screen.getByLabelText("Reason")).toBeInTheDocument();
  });

  it("rejects an empty reason without calling the service", async () => {
    const user = userEvent.setup();
    const { toast } = await import("sonner");
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture() });
    renderPage();
    await screen.findByText("INV-2026-0001");

    await user.click(screen.getByRole("button", { name: /^void$/i }));
    await screen.findByText("Void this invoice");
    await user.click(screen.getByRole("button", { name: /^void invoice$/i }));

    expect(toast.error).toHaveBeenCalledWith("Explain why this invoice is being voided");
    expect(mockedService.void).not.toHaveBeenCalled();
  });

  it("rejects a too-short reason (mirrors the backend's 3-character minimum) without calling the service", async () => {
    const user = userEvent.setup();
    const { toast } = await import("sonner");
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture() });
    renderPage();
    await screen.findByText("INV-2026-0001");

    await user.click(screen.getByRole("button", { name: /^void$/i }));
    await screen.findByText("Void this invoice");
    await user.type(screen.getByLabelText("Reason"), "ab");
    await user.click(screen.getByRole("button", { name: /^void invoice$/i }));

    expect(toast.error).toHaveBeenCalledWith("Explain why this invoice is being voided");
    expect(mockedService.void).not.toHaveBeenCalled();
  });

  it("calls adminBillingService.void with the trimmed reason once it meets the minimum length", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture() });
    mockedService.void.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "VOID", effectiveStatus: "VOID" }) });
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "VOID", effectiveStatus: "VOID", voidReason: "  Duplicate  " }) });
    renderPage();
    await screen.findByText("INV-2026-0001");

    await user.click(screen.getByRole("button", { name: /^void$/i }));
    await screen.findByText("Void this invoice");
    await user.type(screen.getByLabelText("Reason"), "  Duplicate  ");
    await user.click(screen.getByRole("button", { name: /^void invoice$/i }));

    await waitFor(() => expect(mockedService.void).toHaveBeenCalledWith(INVOICE_ID, "Duplicate"));
  });

  it("shows a success toast, closes the dialog, clears the reason, and refreshes the invoice", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture() });
    mockedService.void.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "VOID", effectiveStatus: "VOID" }) });
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "VOID", effectiveStatus: "VOID", voidReason: "Duplicate invoice" }) });
    renderPage();
    await screen.findByText("INV-2026-0001");

    await user.click(screen.getByRole("button", { name: /^void$/i }));
    await screen.findByText("Void this invoice");
    await user.type(screen.getByLabelText("Reason"), "Duplicate invoice");
    await user.click(screen.getByRole("button", { name: /^void invoice$/i }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Invoice voided"));
    await waitFor(() => expect(screen.queryByText("Void this invoice")).not.toBeInTheDocument());
    expect(mockedService.get).toHaveBeenCalledTimes(2);
    expect(await screen.findByText("Duplicate invoice")).toBeInTheDocument();
  });

  it("on failure shows an error toast and keeps the dialog open with the reason preserved", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture() });
    mockedService.void.mockRejectedValueOnce(new ApiError(409, "This invoice is already void."));
    renderPage();
    await screen.findByText("INV-2026-0001");

    await user.click(screen.getByRole("button", { name: /^void$/i }));
    await screen.findByText("Void this invoice");
    await user.type(screen.getByLabelText("Reason"), "Duplicate invoice");
    await user.click(screen.getByRole("button", { name: /^void invoice$/i }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't void invoice", { description: "This invoice is already void." }),
    );
    expect(screen.getByText("Void this invoice")).toBeInTheDocument();
    expect(screen.getByLabelText("Reason")).toHaveValue("Duplicate invoice");
  });

  it("canceling via the dialog's close control does not call the service", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture() });
    renderPage();
    await screen.findByText("INV-2026-0001");

    await user.click(screen.getByRole("button", { name: /^void$/i }));
    await screen.findByText("Void this invoice");
    await user.type(screen.getByLabelText("Reason"), "Duplicate invoice");
    await user.click(screen.getByRole("button", { name: /close/i }));

    expect(screen.queryByText("Void this invoice")).not.toBeInTheDocument();
    expect(mockedService.void).not.toHaveBeenCalled();
  });

  it("disables the submit button while voiding is in flight", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture() });
    mockedService.void.mockReturnValueOnce(new Promise(() => {}));
    renderPage();
    await screen.findByText("INV-2026-0001");

    await user.click(screen.getByRole("button", { name: /^void$/i }));
    await screen.findByText("Void this invoice");
    await user.type(screen.getByLabelText("Reason"), "Duplicate invoice");
    const submitButton = screen.getByRole("button", { name: /^void invoice$/i });
    await user.click(submitButton);

    await waitFor(() => expect(submitButton).toBeDisabled());
  });
});

describe("AdminBillingDetailPage: record payment received directly", () => {
  it("opens the record-payment dialog with the invoice's currency shown on the amount field", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "UNPAID", currency: "EUR" }) });
    renderPage();
    await screen.findByText("INV-2026-0001");

    await user.click(screen.getByRole("button", { name: /record payment received directly/i }));

    expect(await screen.findByText("Record a payment received directly")).toBeInTheDocument();
    expect(screen.getByLabelText("Amount (EUR)")).toBeInTheDocument();
  });

  it("rejects a submission with no amount, no date, and no payment method", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "UNPAID" }) });
    renderPage();
    await screen.findByText("INV-2026-0001");

    await user.click(screen.getByRole("button", { name: /record payment received directly/i }));
    await screen.findByText("Record a payment received directly");
    await user.click(screen.getByRole("button", { name: /^record payment$/i }));

    expect(await screen.findByText("Enter an amount greater than zero")).toBeInTheDocument();
    expect(screen.getByText("Enter the date the money was received")).toBeInTheDocument();
    expect(screen.getByText("Describe how the transfer was made")).toBeInTheDocument();
    expect(mockedService.recordDirectPayment).not.toHaveBeenCalled();
  });

  it("rejects a zero amount", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "UNPAID" }) });
    renderPage();
    await screen.findByText("INV-2026-0001");

    await user.click(screen.getByRole("button", { name: /record payment received directly/i }));
    await screen.findByText("Record a payment received directly");
    await user.type(screen.getByLabelText(/amount/i), "0");
    await user.type(screen.getByLabelText("Date received"), "2026-03-01");
    await user.type(screen.getByLabelText("Payment method"), "Bank wire");
    await user.click(screen.getByRole("button", { name: /^record payment$/i }));

    expect(await screen.findByText("Enter an amount greater than zero")).toBeInTheDocument();
    expect(mockedService.recordDirectPayment).not.toHaveBeenCalled();
  });

  it("submits the exact expected payload, always using the invoice's own currency", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "UNPAID", currency: "EUR" }) });
    mockedService.recordDirectPayment.mockResolvedValueOnce({});
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "PARTIALLY_PAID", currency: "EUR" }) });
    renderPage();
    await screen.findByText("INV-2026-0001");

    await user.click(screen.getByRole("button", { name: /record payment received directly/i }));
    await screen.findByText("Record a payment received directly");
    await user.type(screen.getByLabelText(/amount/i), "250.50");
    await user.type(screen.getByLabelText("Date received"), "2026-03-01");
    await user.type(screen.getByLabelText("Payment method"), "Bank wire");
    await user.type(screen.getByLabelText(/transaction reference/i), "REF-123");
    await user.type(screen.getByLabelText(/notes/i), "Received via bank transfer");
    await user.click(screen.getByRole("button", { name: /^record payment$/i }));

    await waitFor(() =>
      expect(mockedService.recordDirectPayment).toHaveBeenCalledWith({
        invoiceId: INVOICE_ID,
        amountCents: 25_050,
        currency: "EUR",
        receivedAt: "2026-03-01",
        paymentMethod: "Bank wire",
        transactionReference: "REF-123",
        adminNotes: "Received via bank transfer",
      }),
    );
  });

  it("omits optional fields entirely when left blank", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "UNPAID" }) });
    mockedService.recordDirectPayment.mockResolvedValueOnce({});
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "PARTIALLY_PAID" }) });
    renderPage();
    await screen.findByText("INV-2026-0001");

    await user.click(screen.getByRole("button", { name: /record payment received directly/i }));
    await screen.findByText("Record a payment received directly");
    await user.type(screen.getByLabelText(/amount/i), "100");
    await user.type(screen.getByLabelText("Date received"), "2026-03-01");
    await user.type(screen.getByLabelText("Payment method"), "Cash");
    await user.click(screen.getByRole("button", { name: /^record payment$/i }));

    await waitFor(() =>
      expect(mockedService.recordDirectPayment).toHaveBeenCalledWith(
        expect.objectContaining({ transactionReference: undefined, adminNotes: undefined }),
      ),
    );
  });

  it("shows a success toast, closes the dialog, and refreshes the invoice after recording", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "UNPAID" }) });
    mockedService.recordDirectPayment.mockResolvedValueOnce({});
    mockedService.get.mockResolvedValueOnce({
      invoice: invoiceFixture({ status: "PARTIALLY_PAID", effectiveStatus: "PARTIALLY_PAID", amountPaidCents: 10_000, outstandingCents: 140_000 }),
    });
    renderPage();
    await screen.findByText("INV-2026-0001");

    await user.click(screen.getByRole("button", { name: /record payment received directly/i }));
    await screen.findByText("Record a payment received directly");
    await user.type(screen.getByLabelText(/amount/i), "100");
    await user.type(screen.getByLabelText("Date received"), "2026-03-01");
    await user.type(screen.getByLabelText("Payment method"), "Cash");
    await user.click(screen.getByRole("button", { name: /^record payment$/i }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Payment recorded"));
    await waitFor(() => expect(screen.queryByText("Record a payment received directly")).not.toBeInTheDocument());
    expect(mockedService.get).toHaveBeenCalledTimes(2);
    expect(await screen.findByText("Partially paid")).toBeInTheDocument();
  });

  it("on failure shows an error toast, keeps the dialog open, and preserves the entered values", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "UNPAID" }) });
    mockedService.recordDirectPayment.mockRejectedValueOnce(new ApiError(409, "This invoice is not currently eligible to receive payments."));
    renderPage();
    await screen.findByText("INV-2026-0001");

    await user.click(screen.getByRole("button", { name: /record payment received directly/i }));
    await screen.findByText("Record a payment received directly");
    await user.type(screen.getByLabelText(/amount/i), "100");
    await user.type(screen.getByLabelText("Date received"), "2026-03-01");
    await user.type(screen.getByLabelText("Payment method"), "Cash");
    await user.click(screen.getByRole("button", { name: /^record payment$/i }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't record payment", {
        description: "This invoice is not currently eligible to receive payments.",
      }),
    );
    expect(screen.getByText("Record a payment received directly")).toBeInTheDocument();
    expect(screen.getByLabelText(/amount/i)).toHaveValue(100);
    expect(screen.getByLabelText("Payment method")).toHaveValue("Cash");
    expect(mockedService.get).toHaveBeenCalledTimes(1);
  });

  it("disables the submit button while the request is pending", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoiceFixture({ status: "UNPAID" }) });
    mockedService.recordDirectPayment.mockReturnValueOnce(new Promise(() => {}));
    renderPage();
    await screen.findByText("INV-2026-0001");

    await user.click(screen.getByRole("button", { name: /record payment received directly/i }));
    await screen.findByText("Record a payment received directly");
    await user.type(screen.getByLabelText(/amount/i), "100");
    await user.type(screen.getByLabelText("Date received"), "2026-03-01");
    await user.type(screen.getByLabelText("Payment method"), "Cash");
    const submitButton = screen.getByRole("button", { name: /^record payment$/i });
    await user.click(submitButton);

    await waitFor(() => expect(submitButton).toBeDisabled());
  });
});
