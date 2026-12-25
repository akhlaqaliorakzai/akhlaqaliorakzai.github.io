import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Toaster } from "sonner";
import { SubmitPaymentProofForm } from "./submit-payment-proof-form";
import { brandBillingService } from "@/services/brand-billing.service";
import type { Invoice } from "@/types/billing";

vi.mock("@/services/brand-billing.service", () => ({
  brandBillingService: {
    submitProof: vi.fn(),
  },
}));

const mockedService = vi.mocked(brandBillingService);

const invoice: Invoice = {
  id: "inv-1",
  invoiceNumber: "INV-2026-0001",
  brandId: "brand-1",
  campaignId: null,
  currency: "USD",
  totalAmountCents: 10000,
  description: null,
  status: "UNPAID",
  issueDate: "2026-12-01",
  dueDate: "2026-12-31",
  issuedAt: "2026-12-01",
  voidedAt: null,
  voidReason: null,
  supersedesInvoiceId: null,
  createdByUserId: "admin-1",
  createdAt: "2026-12-01",
  updatedAt: "2026-12-01",
  amountPaidCents: 0,
  outstandingCents: 10000,
  effectiveStatus: "UNPAID",
};

function renderForm(onSubmitted = vi.fn()) {
  render(
    <>
      <Toaster />
      <SubmitPaymentProofForm invoice={invoice} onSubmitted={onSubmitted} />
    </>,
  );
  return onSubmitted;
}

beforeEach(() => {
  mockedService.submitProof.mockReset();
});

describe("SubmitPaymentProofForm", () => {
  it("requires a receipt file before submitting", async () => {
    const user = userEvent.setup();
    const onSubmitted = renderForm();

    await user.clear(screen.getByLabelText(/transfer date/i));
    await user.type(screen.getByLabelText(/transfer date/i), "2026-12-15");
    await user.type(screen.getByLabelText(/payment method/i), "Bank wire");
    await user.click(screen.getByRole("button", { name: /submit payment proof/i }));

    await waitFor(() => expect(screen.getByText(/attach a receipt/i)).toBeInTheDocument());
    expect(mockedService.submitProof).not.toHaveBeenCalled();
    expect(onSubmitted).not.toHaveBeenCalled();
  });

  it("submits the form and resets on success", async () => {
    const user = userEvent.setup();
    const onSubmitted = renderForm();
    mockedService.submitProof.mockResolvedValueOnce({
      submission: { id: "sub-1" } as never,
    });

    await user.type(screen.getByLabelText(/transfer date/i), "2026-12-15");
    await user.type(screen.getByLabelText(/payment method/i), "Bank wire");
    const file = new File(["receipt"], "receipt.png", { type: "image/png" });
    const fileInput = screen.getByLabelText(/receipt or screenshot/i);
    await user.upload(fileInput, file);

    await user.click(screen.getByRole("button", { name: /submit payment proof/i }));

    await waitFor(() => expect(mockedService.submitProof).toHaveBeenCalledTimes(1));
    expect(mockedService.submitProof).toHaveBeenCalledWith(
      "inv-1",
      expect.objectContaining({ currency: "USD", paymentMethod: "Bank wire" }),
    );
    await waitFor(() => expect(onSubmitted).toHaveBeenCalledTimes(1));
  });

  it("surfaces a server-side error without clearing the form", async () => {
    const user = userEvent.setup();
    const onSubmitted = renderForm();
    mockedService.submitProof.mockRejectedValueOnce(new Error("Currency must match the invoice."));

    await user.type(screen.getByLabelText(/transfer date/i), "2026-12-15");
    await user.type(screen.getByLabelText(/payment method/i), "Bank wire");
    const file = new File(["receipt"], "receipt.png", { type: "image/png" });
    await user.upload(screen.getByLabelText(/receipt or screenshot/i), file);
    await user.click(screen.getByRole("button", { name: /submit payment proof/i }));

    await waitFor(() => expect(mockedService.submitProof).toHaveBeenCalledTimes(1));
    expect(onSubmitted).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/payment method/i)).toHaveValue("Bank wire");
  });
});
