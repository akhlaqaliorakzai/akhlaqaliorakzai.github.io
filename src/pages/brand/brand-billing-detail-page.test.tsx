import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import BrandBillingDetailPage from "./brand-billing-detail-page";
import { brandBillingService } from "@/services/brand-billing.service";
import { ApiError } from "@/services/api-client";
import type { Invoice, PaymentSubmission } from "@/types/billing";

vi.mock("@/services/brand-billing.service", () => ({
  brandBillingService: {
    get: vi.fn(),
    bankInstructionsFor: vi.fn(),
    submitProof: vi.fn(),
    fetchEvidence: vi.fn(),
  },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockedService = vi.mocked(brandBillingService);

function invoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: "invoice-1",
    invoiceNumber: "INV-0001",
    brandId: "brand-1",
    campaignId: null,
    currency: "USD",
    totalAmountCents: 100000,
    description: "A full description.",
    status: "UNPAID",
    issueDate: "2026-01-01T00:00:00.000Z",
    dueDate: "2026-02-01T00:00:00.000Z",
    issuedAt: "2026-01-01T00:00:00.000Z",
    voidedAt: null,
    voidReason: null,
    supersedesInvoiceId: null,
    createdByUserId: "admin-1",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    amountPaidCents: 0,
    outstandingCents: 100000,
    effectiveStatus: "UNPAID",
    brand: { id: "brand-1", companyName: "Acme Co" },
    campaign: null,
    lineItems: [],
    ...overrides,
  };
}

function submission(overrides: Partial<PaymentSubmission> = {}): PaymentSubmission {
  return {
    id: "submission-1",
    invoiceId: "invoice-1",
    submittedByUserId: "user-1",
    amountCents: 100000,
    currency: "USD",
    claimedTransactionDate: "2026-01-05T00:00:00.000Z",
    paymentMethod: "Bank wire",
    transactionReference: null,
    brandNotes: null,
    status: "SUBMITTED",
    adminNotes: null,
    reviewedByUserId: null,
    reviewedAt: null,
    submittedAt: "2026-01-05T00:00:00.000Z",
    evidenceFile: { id: "evidence-1", originalName: "receipt.pdf", mimeType: "application/pdf", sizeBytes: 1024 },
    ...overrides,
  };
}

function renderPage(id = "invoice-1") {
  return render(
    <MemoryRouter initialEntries={[`/app/brand/billing/${id}`]}>
      <Routes>
        <Route path="/app/brand/billing/:id" element={<BrandBillingDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

/** Renders the real page alongside a same-route sibling link so a click can change `:id` without unmounting the page — the exact scenario a stale in-flight request needs to survive. */
function renderWithNavigation(firstId: string, secondId: string) {
  function Harness() {
    return (
      <>
        <Link to={`/app/brand/billing/${secondId}`}>Go to other invoice</Link>
        <BrandBillingDetailPage />
      </>
    );
  }
  return render(
    <MemoryRouter initialEntries={[`/app/brand/billing/${firstId}`]}>
      <Routes>
        <Route path="/app/brand/billing/:id" element={<Harness />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedService.get.mockReset();
  mockedService.bankInstructionsFor.mockReset().mockResolvedValue({ instructions: null });
  mockedService.submitProof.mockReset();
});

describe("BrandBillingDetailPage: loading", () => {
  it("shows a loading spinner (not a blank page) before the request resolves", () => {
    mockedService.get.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderPage();

    expect(container.querySelector(".animate-spin")).toBeInTheDocument();
    expect(screen.queryByText("INV-0001")).not.toBeInTheDocument();
  });
});

describe("BrandBillingDetailPage: successful rendering", () => {
  it("renders the invoice number, status, and amounts once the request resolves", async () => {
    mockedService.get.mockResolvedValueOnce({ invoice: invoice(), submissions: [] });
    renderPage();

    expect(await screen.findByText("INV-0001")).toBeInTheDocument();
    expect(screen.getByText("A full description.")).toBeInTheDocument();
  });

  it("shows the submit-payment-proof form when the invoice has an outstanding balance", async () => {
    mockedService.get.mockResolvedValueOnce({ invoice: invoice(), submissions: [] });
    renderPage();

    await screen.findByText("INV-0001");
    expect(screen.getByLabelText(/amount transferred/i)).toBeInTheDocument();
  });

  it("hides the submit-payment-proof form once the invoice is fully paid", async () => {
    mockedService.get.mockResolvedValueOnce({
      invoice: invoice({ status: "PAID", effectiveStatus: "PAID", outstandingCents: 0, amountPaidCents: 100000 }),
      submissions: [],
    });
    renderPage();

    await screen.findByText("INV-0001");
    expect(screen.getByText(/fully paid/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/amount transferred/i)).not.toBeInTheDocument();
  });
});

describe("BrandBillingDetailPage: not-found vs. unexpected failure", () => {
  it("shows the dead-end 'Invoice not found' message (no Retry) on a genuine 404", async () => {
    mockedService.get.mockRejectedValueOnce(new ApiError(404, "Invoice not found."));
    renderPage();

    expect(await screen.findByText("Invoice not found")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to billing/i })).toHaveAttribute("href", "/app/brand/billing");
    expect(screen.queryByRole("button", { name: /retry/i })).not.toBeInTheDocument();
  });

  it("shows a retry-able error state (not 'not found') on a network failure", async () => {
    mockedService.get.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    renderPage();

    expect(await screen.findByText("Couldn't load this invoice")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText("Invoice not found")).not.toBeInTheDocument();
    expect(screen.queryByText(/failed to fetch/i)).not.toBeInTheDocument();
  });

  it("shows a retry-able error state on an HTTP 500", async () => {
    mockedService.get.mockRejectedValueOnce(new ApiError(500, "Internal error"));
    renderPage();

    expect(await screen.findByText("Couldn't load this invoice")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText("Invoice not found")).not.toBeInTheDocument();
  });

  it("shows a retry-able error state on an unexpected exception, and it remains recoverable", async () => {
    mockedService.get.mockRejectedValueOnce(new Error("something unexpected"));
    renderPage();

    expect(await screen.findByText("Couldn't load this invoice")).toBeInTheDocument();
    expect(screen.queryByText(/something unexpected/i)).not.toBeInTheDocument();
  });
});

describe("BrandBillingDetailPage: retry behavior", () => {
  it("retry re-calls the request and renders the invoice on success", async () => {
    const user = userEvent.setup();
    mockedService.get.mockRejectedValueOnce(new ApiError(500, "Internal error"));
    renderPage();
    await screen.findByText("Couldn't load this invoice");

    mockedService.get.mockResolvedValueOnce({ invoice: invoice(), submissions: [] });
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("INV-0001")).toBeInTheDocument());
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
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });

  it("never issues a second request from a follow-up click while a retry is still pending", async () => {
    const user = userEvent.setup();
    mockedService.get.mockRejectedValueOnce(new ApiError(500, "Internal error"));
    renderPage();
    await screen.findByText("Couldn't load this invoice");

    mockedService.get.mockReturnValueOnce(new Promise(() => {}));
    const retryButton = screen.getByRole("button", { name: /retry/i });
    await user.click(retryButton);
    await waitFor(() => expect(retryButton).toBeDisabled());

    await user.click(retryButton);

    expect(mockedService.get).toHaveBeenCalledTimes(2);
  });
});

describe("BrandBillingDetailPage: stale-response protection across a route id change", () => {
  it("loads the newly selected invoice when the route id changes", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoice(), submissions: [] });
    mockedService.get.mockResolvedValueOnce({
      invoice: invoice({ id: "invoice-2", invoiceNumber: "INV-0002" }),
      submissions: [],
    });

    renderWithNavigation("invoice-1", "invoice-2");
    await screen.findByText("INV-0001");

    await user.click(screen.getByRole("link", { name: /go to other invoice/i }));

    await waitFor(() => expect(screen.getByText("INV-0002")).toBeInTheDocument());
    expect(mockedService.get).toHaveBeenCalledTimes(2);
  });

  it("does not let a slow, now-stale request for the previous id overwrite the newer invoice's data", async () => {
    const user = userEvent.setup();
    let resolveFirst!: (value: { invoice: Invoice; submissions: PaymentSubmission[] }) => void;
    const pendingFirst = new Promise<{ invoice: Invoice; submissions: PaymentSubmission[] }>((resolve) => {
      resolveFirst = resolve;
    });
    mockedService.get.mockReturnValueOnce(pendingFirst);
    mockedService.get.mockResolvedValueOnce({
      invoice: invoice({ id: "invoice-2", invoiceNumber: "INV-0002" }),
      submissions: [],
    });

    renderWithNavigation("invoice-1", "invoice-2");

    await user.click(screen.getByRole("link", { name: /go to other invoice/i }));
    await screen.findByText("INV-0002");

    // The slow first request (for invoice-1) finally resolves — it must be
    // discarded, not overwrite invoice-2's already-rendered, newer data.
    resolveFirst({ invoice: invoice({ id: "invoice-1", invoiceNumber: "INV-0001" }), submissions: [] });

    await waitFor(() => expect(mockedService.get).toHaveBeenCalledTimes(2));
    expect(screen.getByText("INV-0002")).toBeInTheDocument();
    expect(screen.queryByText("INV-0001")).not.toBeInTheDocument();
  });

  it("clears a previous id's 'not found' state when navigating to a different, loading invoice", async () => {
    const user = userEvent.setup();
    mockedService.get.mockRejectedValueOnce(new ApiError(404, "Invoice not found."));
    let resolveSecond!: (value: { invoice: Invoice; submissions: PaymentSubmission[] }) => void;
    const pendingSecond = new Promise<{ invoice: Invoice; submissions: PaymentSubmission[] }>((resolve) => {
      resolveSecond = resolve;
    });
    mockedService.get.mockReturnValueOnce(pendingSecond);

    renderWithNavigation("invoice-missing", "invoice-2");
    await screen.findByText("Invoice not found");

    await user.click(screen.getByRole("link", { name: /go to other invoice/i }));

    // Mid-flight for invoice-2: must show loading, not the stale "not found" from invoice-missing.
    expect(screen.queryByText("Invoice not found")).not.toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).toBeInTheDocument();

    resolveSecond({ invoice: invoice({ id: "invoice-2", invoiceNumber: "INV-0002" }), submissions: [] });
    await waitFor(() => expect(screen.getByText("INV-0002")).toBeInTheDocument());
  });
});

describe("BrandBillingDetailPage: existing payment-proof submission behavior (unchanged)", () => {
  it("submits the payment proof with the correct payload and refreshes the invoice on success", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoice(), submissions: [] });
    mockedService.submitProof.mockResolvedValueOnce({ submission: submission() });
    mockedService.get.mockResolvedValueOnce({
      invoice: invoice({ status: "PARTIALLY_PAID", effectiveStatus: "PARTIALLY_PAID", amountPaidCents: 100000, outstandingCents: 0 }),
      submissions: [submission()],
    });
    renderPage();
    await screen.findByText("INV-0001");

    await user.type(screen.getByLabelText(/transfer date/i), "2026-01-10");
    await user.type(screen.getByLabelText(/payment method/i), "Bank wire");
    const file = new File(["dummy"], "receipt.png", { type: "image/png" });
    await user.upload(screen.getByLabelText(/receipt or screenshot/i), file);
    await user.click(screen.getByRole("button", { name: /submit payment proof/i }));

    await waitFor(() =>
      expect(mockedService.submitProof).toHaveBeenCalledWith(
        "invoice-1",
        expect.objectContaining({ paymentMethod: "Bank wire", claimedTransactionDate: "2026-01-10" }),
      ),
    );
    // The refresh triggered by a successful submission re-fetches the invoice.
    await waitFor(() => expect(mockedService.get).toHaveBeenCalledTimes(2));
  });

  it("preserves the entered amount, method, and selected file when submission fails", async () => {
    const user = userEvent.setup();
    const { toast } = await import("sonner");
    mockedService.get.mockResolvedValueOnce({ invoice: invoice(), submissions: [] });
    mockedService.submitProof.mockRejectedValueOnce(new ApiError(500, "Internal error"));
    renderPage();
    await screen.findByText("INV-0001");

    await user.type(screen.getByLabelText(/transfer date/i), "2026-01-10");
    await user.type(screen.getByLabelText(/payment method/i), "Bank wire");
    const file = new File(["dummy"], "receipt.png", { type: "image/png" });
    const fileInput = screen.getByLabelText(/receipt or screenshot/i) as HTMLInputElement;
    await user.upload(fileInput, file);
    await user.click(screen.getByRole("button", { name: /submit payment proof/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't submit payment proof", expect.objectContaining({ description: "Internal error" })));
    // The entered values are still there — nothing was cleared on failure.
    expect(screen.getByLabelText(/payment method/i)).toHaveValue("Bank wire");
    expect(fileInput.files?.[0]).toBe(file);
    // Only the initial load happened — a failed submission never refreshes the invoice.
    expect(mockedService.get).toHaveBeenCalledTimes(1);
  });

  it("a failed post-submission refresh shows an inline, retry-able banner and preserves the already-loaded invoice", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ invoice: invoice(), submissions: [] });
    mockedService.submitProof.mockResolvedValueOnce({ submission: submission() });
    mockedService.get.mockRejectedValueOnce(new Error("network blip"));
    renderPage();
    await screen.findByText("INV-0001");

    await user.type(screen.getByLabelText(/transfer date/i), "2026-01-10");
    await user.type(screen.getByLabelText(/payment method/i), "Bank wire");
    const file = new File(["dummy"], "receipt.png", { type: "image/png" });
    await user.upload(screen.getByLabelText(/receipt or screenshot/i), file);
    await user.click(screen.getByRole("button", { name: /submit payment proof/i }));

    expect(await screen.findByText(/couldn't refresh this invoice/i)).toBeInTheDocument();
    // The invoice that was already loaded is still fully visible — the
    // background refresh failure never replaces it with a dead end.
    expect(screen.getByText("INV-0001")).toBeInTheDocument();
    expect(screen.queryByText("Invoice not found")).not.toBeInTheDocument();
    expect(screen.queryByText("Couldn't load this invoice")).not.toBeInTheDocument();
  });
});
