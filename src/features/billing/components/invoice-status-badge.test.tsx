import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { InvoiceStatusBadge } from "./invoice-status-badge";
import { PaymentSubmissionStatusBadge } from "./payment-submission-status-badge";

describe("InvoiceStatusBadge", () => {
  it("renders the OVERDUE computed status distinctly from UNPAID", () => {
    const { rerender } = render(<InvoiceStatusBadge status="UNPAID" />);
    expect(screen.getByText("Unpaid")).toBeInTheDocument();

    rerender(<InvoiceStatusBadge status="OVERDUE" />);
    expect(screen.getByText("Overdue")).toBeInTheDocument();
  });

  it.each([
    ["DRAFT", "Draft"],
    ["PARTIALLY_PAID", "Partially paid"],
    ["PAID", "Paid"],
    ["VOID", "Void"],
  ] as const)("maps %s to label %s", (status, label) => {
    render(<InvoiceStatusBadge status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});

describe("PaymentSubmissionStatusBadge", () => {
  it.each([
    ["SUBMITTED", "Submitted"],
    ["UNDER_REVIEW", "Under review"],
    ["VERIFIED", "Verified"],
    ["REJECTED", "Rejected"],
  ] as const)("maps %s to label %s", (status, label) => {
    render(<PaymentSubmissionStatusBadge status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});
