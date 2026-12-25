import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Toaster } from "sonner";
import { AdminBillingSubmissionsPanel } from "./admin-submissions-panel";
import { adminBillingService } from "@/services/admin-billing.service";
import { ApiError } from "@/services/api-client";
import type { PaymentSubmission, PaymentSubmissionStatus } from "@/types/billing";
import type { PaginatedResult } from "@/types/campaign-management";

vi.mock("@/services/admin-billing.service", () => ({
  adminBillingService: {
    listSubmissions: vi.fn(),
    markUnderReview: vi.fn(),
    reject: vi.fn(),
    verify: vi.fn(),
    fetchEvidence: vi.fn(),
  },
}));

const mockedService = vi.mocked(adminBillingService);

function submission(overrides: Partial<PaymentSubmission> = {}): PaymentSubmission {
  return {
    id: "sub-1",
    invoiceId: "inv-1",
    submittedByUserId: "user-1",
    amountCents: 5000,
    currency: "USD",
    claimedTransactionDate: "2026-12-10",
    paymentMethod: "Bank wire",
    transactionReference: "REF123",
    brandNotes: null,
    status: "SUBMITTED",
    adminNotes: null,
    reviewedByUserId: null,
    reviewedAt: null,
    submittedAt: "2026-12-11",
    evidenceFile: { id: "file-1", originalName: "receipt.png", mimeType: "image/png", sizeBytes: 100 },
    invoice: { id: "inv-1", invoiceNumber: "INV-2026-0001", currency: "USD", brandId: "brand-1", brand: { companyName: "Acme Co" } },
    ...overrides,
  };
}

function page(items: PaymentSubmission[]): PaginatedResult<PaymentSubmission> {
  return { items, page: 1, pageSize: 50, total: items.length, totalPages: 1 };
}

function renderPanel(props: Parameters<typeof AdminBillingSubmissionsPanel>[0] = {}) {
  return render(
    <>
      <Toaster />
      <AdminBillingSubmissionsPanel {...props} />
    </>,
  );
}

beforeEach(() => {
  mockedService.listSubmissions.mockReset();
  mockedService.markUnderReview.mockReset();
  mockedService.reject.mockReset();
  mockedService.verify.mockReset();
  mockedService.fetchEvidence.mockReset();
});

describe("AdminBillingSubmissionsPanel: loading", () => {
  it("shows a skeleton while the initial request is pending", () => {
    mockedService.listSubmissions.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderPanel();

    expect(container.querySelectorAll(".animate-pulse").length).toBeGreaterThan(0);
    expect(screen.queryByText("Nothing here")).not.toBeInTheDocument();
  });
});

describe("AdminBillingSubmissionsPanel: query scoping and defaults", () => {
  it("defaults to the SUBMITTED filter for the global cross-invoice queue (no invoiceId)", async () => {
    mockedService.listSubmissions.mockResolvedValue(page([]));
    renderPanel();

    await screen.findByText("Nothing here");
    expect(mockedService.listSubmissions).toHaveBeenCalledWith({ invoiceId: undefined, status: "SUBMITTED", pageSize: 50 });
  });

  it("defaults to 'All' statuses when scoped to a single invoice", async () => {
    mockedService.listSubmissions.mockResolvedValue(page([]));
    renderPanel({ invoiceId: "inv-1" });

    await screen.findByText("Nothing here");
    expect(mockedService.listSubmissions).toHaveBeenCalledWith({ invoiceId: "inv-1", status: undefined, pageSize: 50 });
  });

  it("re-queries with the new status when the filter changes", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValue(page([]));
    renderPanel();
    await screen.findByText("Nothing here");

    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "VERIFIED" }));

    await waitFor(() =>
      expect(mockedService.listSubmissions).toHaveBeenLastCalledWith({ invoiceId: undefined, status: "VERIFIED", pageSize: 50 }),
    );
  });
});

describe("AdminBillingSubmissionsPanel: successful rendering", () => {
  it("shows the empty state when there are no submissions", async () => {
    mockedService.listSubmissions.mockResolvedValueOnce(page([]));
    renderPanel();

    expect(await screen.findByText("Nothing here")).toBeInTheDocument();
  });

  it("renders brand, invoice number, claimed amount/date/method/reference, and the status badge", async () => {
    mockedService.listSubmissions.mockResolvedValueOnce(page([submission()]));
    renderPanel();

    expect(await screen.findByText(/Acme Co · INV-2026-0001/)).toBeInTheDocument();
    expect(screen.getByText(/Claimed \$50\.00 on/)).toBeInTheDocument();
    expect(screen.getByText(/via Bank wire/)).toBeInTheDocument();
    expect(screen.getByText(/Ref: REF123/)).toBeInTheDocument();
    expect(screen.getByText("Submitted")).toBeInTheDocument();
  });

  it("omits the reference suffix when none was given", async () => {
    mockedService.listSubmissions.mockResolvedValueOnce(page([submission({ transactionReference: null })]));
    renderPanel();

    await screen.findByText(/Acme Co/);
    expect(screen.queryByText(/Ref:/)).not.toBeInTheDocument();
  });

  it("shows the brand's own notes when present", async () => {
    mockedService.listSubmissions.mockResolvedValueOnce(page([submission({ brandNotes: "Sent via international wire" })]));
    renderPanel();

    expect(await screen.findByText('"Sent via international wire"')).toBeInTheDocument();
  });

  it("renders an evidence-view button for every submission", async () => {
    mockedService.listSubmissions.mockResolvedValueOnce(page([submission()]));
    renderPanel();

    expect(await screen.findByRole("button", { name: /view evidence/i })).toBeInTheDocument();
  });

  it("shows the rejection note for a rejected submission instead of review actions", async () => {
    mockedService.listSubmissions.mockResolvedValueOnce(
      page([submission({ status: "REJECTED", adminNotes: "Illegible receipt" })]),
    );
    renderPanel();

    expect(await screen.findByText("Rejected: Illegible receipt")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /verify payment/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^reject$/i })).not.toBeInTheDocument();
  });
});

describe("AdminBillingSubmissionsPanel: action availability by status", () => {
  const CASES: Array<{ status: PaymentSubmissionStatus; verify: boolean; underReview: boolean; reject: boolean }> = [
    { status: "SUBMITTED", verify: true, underReview: true, reject: true },
    { status: "UNDER_REVIEW", verify: true, underReview: false, reject: true },
    { status: "VERIFIED", verify: false, underReview: false, reject: false },
    { status: "REJECTED", verify: false, underReview: false, reject: false },
  ];

  for (const { status, verify, underReview, reject } of CASES) {
    it(`for a ${status} submission: verify=${verify}, mark-under-review=${underReview}, reject=${reject}`, async () => {
      mockedService.listSubmissions.mockResolvedValueOnce(page([submission({ status })]));
      renderPanel();
      await screen.findByText(/Acme Co/);

      const verifyBtn = screen.queryByRole("button", { name: /verify payment/i });
      const underReviewBtn = screen.queryByRole("button", { name: /mark under review/i });
      const rejectBtn = screen.queryByRole("button", { name: /^reject$/i });
      if (verify) expect(verifyBtn).toBeInTheDocument();
      else expect(verifyBtn).not.toBeInTheDocument();
      if (underReview) expect(underReviewBtn).toBeInTheDocument();
      else expect(underReviewBtn).not.toBeInTheDocument();
      if (reject) expect(rejectBtn).toBeInTheDocument();
      else expect(rejectBtn).not.toBeInTheDocument();
    });
  }
});

describe("AdminBillingSubmissionsPanel: mark under review", () => {
  it("calls markUnderReview with the submission id and refreshes on success", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValue(page([submission()]));
    mockedService.markUnderReview.mockResolvedValueOnce({ submission: submission({ status: "UNDER_REVIEW" }) });
    const onChanged = vi.fn();
    renderPanel({ onChanged });

    await screen.findByText(/Acme Co/);
    await user.click(screen.getByRole("button", { name: /mark under review/i }));

    await waitFor(() => expect(mockedService.markUnderReview).toHaveBeenCalledWith("sub-1"));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(mockedService.listSubmissions).toHaveBeenCalledTimes(2);
  });

  it("shows a success toast", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValue(page([submission()]));
    mockedService.markUnderReview.mockResolvedValueOnce({ submission: submission({ status: "UNDER_REVIEW" }) });
    renderPanel();

    await screen.findByText(/Acme Co/);
    await user.click(screen.getByRole("button", { name: /mark under review/i }));

    expect(await screen.findByText("Marked under review")).toBeInTheDocument();
  });
});

describe("AdminBillingSubmissionsPanel: reject (mirrors the backend's 3-character minimum exactly)", () => {
  it("rejects an empty note without calling the service, and never opens the confirmation dialog", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValue(page([submission()]));
    renderPanel();

    await screen.findByText(/Acme Co/i);
    await user.click(screen.getByRole("button", { name: /^reject$/i }));

    expect(await screen.findByText("Explain what's wrong with this submission.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mockedService.reject).not.toHaveBeenCalled();
  });

  it("rejects a too-short note (1-2 characters) without calling the service, and never opens the confirmation dialog", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValue(page([submission()]));
    renderPanel();

    await screen.findByText(/Acme Co/i);
    await user.type(screen.getByPlaceholderText(/notes \(required to reject/i), "ab");
    await user.click(screen.getByRole("button", { name: /^reject$/i }));

    expect(await screen.findByText("Explain what's wrong with this submission.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mockedService.reject).not.toHaveBeenCalled();
  });

  it("opens a confirmation dialog identifying the submission, and does not call the service before it is confirmed", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValue(page([submission()]));
    renderPanel();

    await screen.findByText(/Acme Co/i);
    await user.type(screen.getByPlaceholderText(/notes \(required to reject/i), "Illegible receipt");
    await user.click(screen.getByRole("button", { name: /^reject$/i }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Reject this payment?");
    expect(dialog).toHaveTextContent("Acme Co");
    expect(dialog).toHaveTextContent("INV-2026-0001");
    expect(dialog).toHaveTextContent("$50.00");
    expect(mockedService.reject).not.toHaveBeenCalled();
  });

  it("canceling the reject confirmation dialog leaves the submission unchanged and never calls the service", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValue(page([submission()]));
    renderPanel();

    await screen.findByText(/Acme Co/i);
    await user.type(screen.getByPlaceholderText(/notes \(required to reject/i), "Illegible receipt");
    await user.click(screen.getByRole("button", { name: /^reject$/i }));
    const dialog = await screen.findByRole("dialog");

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mockedService.reject).not.toHaveBeenCalled();
    expect(screen.getByText("Submitted")).toBeInTheDocument();
  });

  it("rejects a submission with a sufficiently long reason, after confirmation, and refreshes the list", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValue(page([submission()]));
    mockedService.reject.mockResolvedValueOnce({ submission: submission({ status: "REJECTED" }) });
    const onChanged = vi.fn();

    renderPanel({ onChanged });

    await screen.findByText(/Acme Co/i);
    await user.type(screen.getByPlaceholderText(/notes \(required to reject/i), "Illegible receipt");
    await user.click(screen.getByRole("button", { name: /^reject$/i }));
    expect(mockedService.reject).not.toHaveBeenCalled(); // not yet — dialog is open, unconfirmed

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Reject" }));

    await waitFor(() => expect(mockedService.reject).toHaveBeenCalledWith("sub-1", "Illegible receipt"));
    expect(mockedService.reject).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(mockedService.listSubmissions).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("trims the reason before sending it", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValue(page([submission()]));
    mockedService.reject.mockResolvedValueOnce({ submission: submission({ status: "REJECTED" }) });
    renderPanel();

    await screen.findByText(/Acme Co/i);
    await user.type(screen.getByPlaceholderText(/notes \(required to reject/i), "  Illegible receipt  ");
    await user.click(screen.getByRole("button", { name: /^reject$/i }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Reject" }));

    await waitFor(() => expect(mockedService.reject).toHaveBeenCalledWith("sub-1", "Illegible receipt"));
  });

  it("on failure shows an error toast, closes the dialog, and does not refresh", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValue(page([submission()]));
    mockedService.reject.mockRejectedValueOnce(new ApiError(409, "This submission has already been decided."));
    renderPanel();

    await screen.findByText(/Acme Co/i);
    await user.type(screen.getByPlaceholderText(/notes \(required to reject/i), "Illegible receipt");
    await user.click(screen.getByRole("button", { name: /^reject$/i }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Reject" }));

    expect(await screen.findByText("Couldn't update submission")).toBeInTheDocument();
    expect(screen.getByText("This submission has already been decided.")).toBeInTheDocument();
    expect(mockedService.listSubmissions).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("repeated clicks on the dialog's own Reject button while the request is in flight never issue a second call", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValue(page([submission()]));
    mockedService.reject.mockReturnValueOnce(new Promise(() => {}));
    renderPanel();

    await screen.findByText(/Acme Co/i);
    await user.type(screen.getByPlaceholderText(/notes \(required to reject/i), "Illegible receipt");
    await user.click(screen.getByRole("button", { name: /^reject$/i }));
    const dialog = await screen.findByRole("dialog");
    const confirmButton = within(dialog).getByRole("button", { name: "Reject" });

    await user.click(confirmButton);
    await waitFor(() => expect(confirmButton).toBeDisabled());
    await user.click(confirmButton);

    expect(mockedService.reject).toHaveBeenCalledTimes(1);
  });
});

describe("AdminBillingSubmissionsPanel: verify (does not blindly mark the invoice paid — the backend recomputes status from the real payment sum)", () => {
  it("clicking 'Verify payment' opens a confirmation dialog identifying the submission, and does not call the service yet", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValue(page([submission()]));
    renderPanel();

    await screen.findByText(/Acme Co/i);
    await user.click(screen.getByRole("button", { name: /verify payment/i }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Verify this payment?");
    expect(dialog).toHaveTextContent("Acme Co");
    expect(dialog).toHaveTextContent("INV-2026-0001");
    expect(dialog).toHaveTextContent("$50.00");
    expect(mockedService.verify).not.toHaveBeenCalled();
  });

  it("canceling the verify confirmation dialog leaves the submission unchanged and never calls the service", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValue(page([submission()]));
    renderPanel();

    await screen.findByText(/Acme Co/i);
    await user.click(screen.getByRole("button", { name: /verify payment/i }));
    const dialog = await screen.findByRole("dialog");

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mockedService.verify).not.toHaveBeenCalled();
    expect(screen.getByText("Submitted")).toBeInTheDocument();
  });

  it("verifies a submission with no admin notes, after confirmation, and calls onChanged", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValue(page([submission()]));
    mockedService.verify.mockResolvedValueOnce({});
    const onChanged = vi.fn();

    renderPanel({ onChanged });

    await screen.findByText(/Acme Co/i);
    await user.click(screen.getByRole("button", { name: /verify payment/i }));
    expect(mockedService.verify).not.toHaveBeenCalled(); // not yet — dialog is open, unconfirmed

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Verify payment" }));

    await waitFor(() => expect(mockedService.verify).toHaveBeenCalledWith("sub-1", { adminNotes: undefined }));
    expect(mockedService.verify).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(mockedService.listSubmissions).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("includes an optional admin note when one is entered, without requiring it", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValue(page([submission()]));
    mockedService.verify.mockResolvedValueOnce({});
    renderPanel();

    await screen.findByText(/Acme Co/i);
    await user.type(screen.getByPlaceholderText(/notes \(required to reject/i), "Confirmed via bank statement");
    await user.click(screen.getByRole("button", { name: /verify payment/i }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Verify payment" }));

    await waitFor(() =>
      expect(mockedService.verify).toHaveBeenCalledWith("sub-1", { adminNotes: "Confirmed via bank statement" }),
    );
  });

  it("shows a success toast on verification", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValue(page([submission()]));
    mockedService.verify.mockResolvedValueOnce({});
    renderPanel();

    await screen.findByText(/Acme Co/i);
    await user.click(screen.getByRole("button", { name: /verify payment/i }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Verify payment" }));

    expect(await screen.findByText("Payment verified")).toBeInTheDocument();
  });

  it("on failure shows an error toast, closes the dialog, and does not refresh or call onChanged", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValue(page([submission()]));
    mockedService.verify.mockRejectedValueOnce(new ApiError(409, "This invoice is no longer eligible to receive payments."));
    const onChanged = vi.fn();
    renderPanel({ onChanged });

    await screen.findByText(/Acme Co/i);
    await user.click(screen.getByRole("button", { name: /verify payment/i }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Verify payment" }));

    expect(await screen.findByText("Couldn't update submission")).toBeInTheDocument();
    expect(screen.getByText("This invoice is no longer eligible to receive payments.")).toBeInTheDocument();
    expect(onChanged).not.toHaveBeenCalled();
    expect(mockedService.listSubmissions).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("repeated clicks on the dialog's own Verify button while the request is in flight never issue a second call", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValue(page([submission()]));
    mockedService.verify.mockReturnValueOnce(new Promise(() => {}));
    renderPanel();

    await screen.findByText(/Acme Co/i);
    await user.click(screen.getByRole("button", { name: /verify payment/i }));
    const dialog = await screen.findByRole("dialog");
    const confirmButton = within(dialog).getByRole("button", { name: "Verify payment" });

    await user.click(confirmButton);
    await waitFor(() => expect(confirmButton).toBeDisabled());
    await user.click(confirmButton);

    expect(mockedService.verify).toHaveBeenCalledTimes(1);
  });
});

describe("AdminBillingSubmissionsPanel: duplicate-submission prevention and disabled state", () => {
  it("disables all three row action buttons and shows a spinner on the acting row once verify is confirmed and in flight", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValue(page([submission()]));
    mockedService.verify.mockReturnValueOnce(new Promise(() => {}));
    renderPanel();
    await screen.findByText(/Acme Co/i);

    // Captured before the dialog opens: Radix's modal Dialog marks the rest
    // of the page aria-hidden while open, so a *fresh* getByRole query
    // against the row would fail once it's up — these saved element
    // references remain valid to assert against regardless.
    const verifyButton = screen.getByRole("button", { name: /verify payment/i });
    const underReviewButton = screen.getByRole("button", { name: /mark under review/i });
    const rejectButton = screen.getByRole("button", { name: /^reject$/i });

    await user.click(verifyButton);
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Verify payment" }));

    await waitFor(() => expect(verifyButton).toBeDisabled());
    expect(underReviewButton).toBeDisabled();
    expect(rejectButton).toBeDisabled();
    expect(verifyButton.querySelector(".animate-spin")).toBeInTheDocument();
  });

  it("re-enables the row buttons after a failed action", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValue(page([submission()]));
    mockedService.verify.mockRejectedValueOnce(new Error("network down"));
    renderPanel();
    await screen.findByText(/Acme Co/i);

    const verifyButton = screen.getByRole("button", { name: /verify payment/i });
    await user.click(verifyButton);
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Verify payment" }));

    await waitFor(() => expect(verifyButton).not.toBeDisabled());
  });

  it("only disables the row currently being acted on, not every row", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValue(
      page([submission(), submission({ id: "sub-2", invoice: { id: "inv-2", invoiceNumber: "INV-2026-0002", currency: "USD", brandId: "brand-2", brand: { companyName: "Globex" } } })]),
    );
    mockedService.verify.mockReturnValueOnce(new Promise(() => {}));
    renderPanel();
    await screen.findByText(/Acme Co/i);

    const verifyButtons = screen.getAllByRole("button", { name: /verify payment/i });
    await user.click(verifyButtons[0]);
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Verify payment" }));

    await waitFor(() => expect(verifyButtons[0]).toBeDisabled());
    expect(verifyButtons[1]).not.toBeDisabled();
  });
});

describe("AdminBillingSubmissionsPanel: evidence viewing", () => {
  it("fetches the evidence blob for the correct submission id when the view button is clicked", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValueOnce(page([submission()]));
    mockedService.fetchEvidence.mockResolvedValueOnce(new Blob(["fake"], { type: "image/png" }));
    // jsdom has no real createObjectURL/open — stub both so the component's
    // actual "fetch as blob, then open it" logic can run to completion.
    const createObjectURLSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-url");
    const revokeObjectURLSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null);
    renderPanel();

    await screen.findByText(/Acme Co/i);
    await user.click(screen.getByRole("button", { name: /view evidence/i }));

    await waitFor(() => expect(mockedService.fetchEvidence).toHaveBeenCalledWith("sub-1"));
    expect(createObjectURLSpy).toHaveBeenCalled();
    expect(openSpy).toHaveBeenCalledWith("blob:mock-url", "_blank", "noopener,noreferrer");
    createObjectURLSpy.mockRestore();
    revokeObjectURLSpy.mockRestore();
    openSpy.mockRestore();
  });

  it("shows an error toast if fetching the evidence fails", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValueOnce(page([submission()]));
    mockedService.fetchEvidence.mockRejectedValueOnce(new ApiError(404, "Submission not found."));
    renderPanel();

    await screen.findByText(/Acme Co/i);
    await user.click(screen.getByRole("button", { name: /view evidence/i }));

    expect(await screen.findByText("Couldn't load evidence")).toBeInTheDocument();
    expect(screen.getByText("Submission not found.")).toBeInTheDocument();
  });
});

describe("AdminBillingSubmissionsPanel: reliability (error/retry)", () => {
  it("shows a retry-able error state (not a stuck skeleton or plain empty list) when the initial load fails", async () => {
    mockedService.listSubmissions.mockRejectedValueOnce(new Error("network down"));
    renderPanel();

    expect(await screen.findByText("Couldn't load submissions")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText("Nothing here")).not.toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("retry re-calls the list request and renders submissions on success", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockRejectedValueOnce(new Error("network down"));
    renderPanel();
    await screen.findByText("Couldn't load submissions");

    mockedService.listSubmissions.mockResolvedValueOnce(page([submission()]));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText(/Acme Co/)).toBeInTheDocument());
    expect(mockedService.listSubmissions).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockRejectedValueOnce(new Error("first failure"));
    renderPanel();
    await screen.findByText("Couldn't load submissions");

    mockedService.listSubmissions.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedService.listSubmissions).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load submissions")).toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });

  it("never leaves a stuck skeleton/spinner once a failed initial load settles", async () => {
    mockedService.listSubmissions.mockRejectedValueOnce(new Error("network down"));
    renderPanel();

    await screen.findByText("Couldn't load submissions");
    expect(document.querySelectorAll(".animate-pulse").length).toBe(0);
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });
});
