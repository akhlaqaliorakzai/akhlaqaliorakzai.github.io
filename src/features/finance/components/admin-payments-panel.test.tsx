import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { AdminPaymentsPanel } from "./admin-payments-panel";
import { adminFinanceService } from "@/services/admin-finance.service";
import { ApiError } from "@/services/api-client";
import type { AdminPayment } from "@/types/finance";
import type { PaginatedResult } from "@/types/campaign-management";

vi.mock("@/services/admin-finance.service", () => ({
  adminFinanceService: { listPayments: vi.fn(), createPayment: vi.fn(), updatePaymentStatus: vi.fn() },
}));

const mockedService = vi.mocked(adminFinanceService);

function payment(overrides: Partial<AdminPayment> = {}): AdminPayment {
  return {
    id: "p1",
    creatorProfileId: "creator-1",
    walletId: null,
    amountCents: 10_000,
    currency: "USD",
    description: "July payout",
    status: "PENDING",
    txReference: null,
    createdByUserId: "admin-1",
    statusUpdatedByUserId: null,
    statusUpdatedAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    creatorProfile: { id: "creator-1", displayName: "Creator One" },
    ...overrides,
  };
}

function page(items: AdminPayment[], overrides: Partial<PaginatedResult<AdminPayment>> = {}): PaginatedResult<AdminPayment> {
  return { items, page: 1, pageSize: 20, total: items.length, totalPages: 1, ...overrides };
}

function renderPanel(initialEntry: string) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Toaster />
      <Routes>
        <Route path="/app/admin/payouts" element={<AdminPaymentsPanel />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedService.listPayments.mockReset();
  mockedService.updatePaymentStatus.mockReset();
});

describe("AdminPaymentsPanel: creator filter from the URL", () => {
  it("initializes with no creator filter when the URL has none (prior behavior unchanged)", async () => {
    mockedService.listPayments.mockResolvedValueOnce(page([payment()]));
    renderPanel("/app/admin/payouts");

    await screen.findByText("Creator One · $100.00");
    expect(mockedService.listPayments).toHaveBeenCalledWith({
      status: undefined,
      creatorProfileId: undefined,
      page: 1,
      pageSize: 20,
    });
    expect(screen.queryByText("Showing payment records for one creator.")).not.toBeInTheDocument();
  });

  it("initializes the creator filter from a creatorProfileId query param, and shows the filtered-view banner", async () => {
    mockedService.listPayments.mockResolvedValueOnce(page([payment()]));
    renderPanel("/app/admin/payouts?creatorProfileId=creator-1");

    await screen.findByText("Creator One · $100.00");
    expect(mockedService.listPayments).toHaveBeenCalledWith({
      status: undefined,
      creatorProfileId: "creator-1",
      page: 1,
      pageSize: 20,
    });
    expect(screen.getByText("Showing payment records for one creator.")).toBeInTheDocument();
  });

  it("supports direct navigation and a simulated browser refresh (remount) with the same query param", async () => {
    mockedService.listPayments.mockResolvedValueOnce(page([payment()]));
    const { unmount } = renderPanel("/app/admin/payouts?creatorProfileId=creator-1");
    await screen.findByText("Creator One · $100.00");
    unmount();

    mockedService.listPayments.mockResolvedValueOnce(page([payment()]));
    renderPanel("/app/admin/payouts?creatorProfileId=creator-1");
    await screen.findByText("Creator One · $100.00");

    expect(mockedService.listPayments).toHaveBeenLastCalledWith({
      status: undefined,
      creatorProfileId: "creator-1",
      page: 1,
      pageSize: 20,
    });
  });

  it("combines the creator filter with the existing status filter", async () => {
    const user = userEvent.setup();
    mockedService.listPayments.mockResolvedValueOnce(page([payment()]));
    renderPanel("/app/admin/payouts?creatorProfileId=creator-1");
    await screen.findByText("Creator One · $100.00");

    mockedService.listPayments.mockResolvedValueOnce(page([payment({ status: "PAID" })]));
    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "PAID" }));

    await waitFor(() =>
      expect(mockedService.listPayments).toHaveBeenLastCalledWith({
        status: "PAID",
        creatorProfileId: "creator-1",
        page: 1,
        pageSize: 20,
      }),
    );
  });

  it("clearing the creator filter removes the restriction and re-fetches unfiltered", async () => {
    const user = userEvent.setup();
    mockedService.listPayments.mockResolvedValueOnce(page([payment()]));
    renderPanel("/app/admin/payouts?creatorProfileId=creator-1");
    await screen.findByText("Showing payment records for one creator.");

    mockedService.listPayments.mockResolvedValueOnce(page([payment(), payment({ id: "p2", creatorProfile: { id: "creator-2", displayName: "Creator Two" } })]));
    await user.click(screen.getByRole("button", { name: /clear filter/i }));

    await waitFor(() =>
      expect(mockedService.listPayments).toHaveBeenLastCalledWith({
        status: undefined,
        creatorProfileId: undefined,
        page: 1,
        pageSize: 20,
      }),
    );
    expect(screen.queryByText("Showing payment records for one creator.")).not.toBeInTheDocument();
  });
});

describe("AdminPaymentsPanel: loading", () => {
  it("shows the skeleton while the initial request is pending", () => {
    mockedService.listPayments.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderPanel("/app/admin/payouts");

    expect(container.querySelectorAll(".animate-pulse").length).toBeGreaterThan(0);
    expect(screen.queryByText("No payment records")).not.toBeInTheDocument();
  });
});

describe("AdminPaymentsPanel: successful rendering", () => {
  it("shows the empty state when there are no payment records", async () => {
    mockedService.listPayments.mockResolvedValueOnce(page([]));
    renderPanel("/app/admin/payouts");

    expect(await screen.findByText("No payment records")).toBeInTheDocument();
  });

  it("renders a payment's creator, amount, date, description, and status badge", async () => {
    mockedService.listPayments.mockResolvedValueOnce(page([payment()]));
    renderPanel("/app/admin/payouts");

    expect(await screen.findByText("Creator One · $100.00")).toBeInTheDocument();
    expect(screen.getByText("July payout")).toBeInTheDocument();
    expect(screen.getByText("Pending")).toBeInTheDocument();
  });

  it("shows the transaction reference when one is on file", async () => {
    mockedService.listPayments.mockResolvedValueOnce(page([payment({ txReference: "TX-998" })]));
    renderPanel("/app/admin/payouts");

    expect(await screen.findByText("Ref: TX-998")).toBeInTheDocument();
  });
});

describe("AdminPaymentsPanel: status-transition availability (mirrors the backend's lifecycle exactly)", () => {
  const CASES: Array<{ status: AdminPayment["status"]; options: string[] }> = [
    { status: "PENDING", options: ["Mark processing", "Mark failed"] },
    { status: "PROCESSING", options: ["Mark paid", "Mark failed"] },
    { status: "PAID", options: [] },
    { status: "FAILED", options: [] },
  ];

  for (const { status, options } of CASES) {
    it(`for a ${status} payment, offers exactly: ${options.join(", ") || "no transitions (terminal)"}`, async () => {
      mockedService.listPayments.mockResolvedValueOnce(page([payment({ status })]));
      renderPanel("/app/admin/payouts");
      await screen.findByText("Creator One · $100.00");

      for (const label of ["Mark processing", "Mark paid", "Mark failed"]) {
        const button = screen.queryByRole("button", { name: new RegExp(`^${label}$`, "i") });
        if (options.includes(label)) expect(button).toBeInTheDocument();
        else expect(button).not.toBeInTheDocument();
      }
    });
  }
});

describe("AdminPaymentsPanel: changing a payment's status", () => {
  it("calls updatePaymentStatus with the payment id, new status, and an entered transaction reference", async () => {
    const user = userEvent.setup();
    mockedService.listPayments.mockResolvedValueOnce(page([payment()]));
    mockedService.updatePaymentStatus.mockResolvedValueOnce({ payment: payment({ status: "PROCESSING" }) });
    mockedService.listPayments.mockResolvedValueOnce(page([payment({ status: "PROCESSING" })]));
    renderPanel("/app/admin/payouts");
    await screen.findByText("Creator One · $100.00");

    await user.type(screen.getByPlaceholderText(/transaction reference/i), "TX-123");
    await user.click(screen.getByRole("button", { name: /^mark processing$/i }));

    await waitFor(() => expect(mockedService.updatePaymentStatus).toHaveBeenCalledWith("p1", "PROCESSING", "TX-123"));
  });

  it("calls updatePaymentStatus with an undefined reference when none was entered", async () => {
    const user = userEvent.setup();
    mockedService.listPayments.mockResolvedValueOnce(page([payment()]));
    mockedService.updatePaymentStatus.mockResolvedValueOnce({ payment: payment({ status: "FAILED" }) });
    mockedService.listPayments.mockResolvedValueOnce(page([payment({ status: "FAILED" })]));
    renderPanel("/app/admin/payouts");
    await screen.findByText("Creator One · $100.00");

    await user.click(screen.getByRole("button", { name: /^mark failed$/i }));

    await waitFor(() => expect(mockedService.updatePaymentStatus).toHaveBeenCalledWith("p1", "FAILED", undefined));
  });

  it("shows a success toast naming the new status and refreshes the list", async () => {
    const user = userEvent.setup();
    mockedService.listPayments.mockResolvedValueOnce(page([payment()]));
    mockedService.updatePaymentStatus.mockResolvedValueOnce({ payment: payment({ status: "PROCESSING" }) });
    mockedService.listPayments.mockResolvedValueOnce(page([payment({ status: "PROCESSING" })]));
    renderPanel("/app/admin/payouts");
    await screen.findByText("Creator One · $100.00");

    await user.click(screen.getByRole("button", { name: /^mark processing$/i }));

    expect(await screen.findByText("Payment marked processing")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Processing")).toBeInTheDocument());
    expect(mockedService.listPayments).toHaveBeenCalledTimes(2);
  });

  it("on failure shows an error toast with the server's message and does not refresh", async () => {
    const user = userEvent.setup();
    mockedService.listPayments.mockResolvedValueOnce(page([payment()]));
    mockedService.updatePaymentStatus.mockRejectedValueOnce(new ApiError(409, "Cannot move a payment from PENDING to PAID."));
    renderPanel("/app/admin/payouts");
    await screen.findByText("Creator One · $100.00");

    await user.click(screen.getByRole("button", { name: /^mark processing$/i }));

    expect(await screen.findByText("Couldn't update payment")).toBeInTheDocument();
    expect(screen.getByText("Cannot move a payment from PENDING to PAID.")).toBeInTheDocument();
    expect(screen.getByText("Pending")).toBeInTheDocument();
    expect(mockedService.listPayments).toHaveBeenCalledTimes(1);
  });

  it("disables both transition buttons and shows a spinner on the acting row while the request is in flight", async () => {
    const user = userEvent.setup();
    mockedService.listPayments.mockResolvedValueOnce(page([payment()]));
    mockedService.updatePaymentStatus.mockReturnValueOnce(new Promise(() => {}));
    renderPanel("/app/admin/payouts");
    await screen.findByText("Creator One · $100.00");

    const processingButton = screen.getByRole("button", { name: /^mark processing$/i });
    await user.click(processingButton);

    await waitFor(() => expect(processingButton).toBeDisabled());
    expect(screen.getByRole("button", { name: /^mark failed$/i })).toBeDisabled();
    expect(processingButton.querySelector(".animate-spin")).toBeInTheDocument();
  });

  it("never issues a second status-change call from a follow-up click while the first is pending", async () => {
    const user = userEvent.setup();
    mockedService.listPayments.mockResolvedValueOnce(page([payment()]));
    mockedService.updatePaymentStatus.mockReturnValueOnce(new Promise(() => {}));
    renderPanel("/app/admin/payouts");
    await screen.findByText("Creator One · $100.00");

    const processingButton = screen.getByRole("button", { name: /^mark processing$/i });
    await user.click(processingButton);
    await waitFor(() => expect(processingButton).toBeDisabled());

    await user.click(processingButton);

    expect(mockedService.updatePaymentStatus).toHaveBeenCalledTimes(1);
  });

  it("re-enables the buttons after a failed status change", async () => {
    const user = userEvent.setup();
    mockedService.listPayments.mockResolvedValueOnce(page([payment()]));
    mockedService.updatePaymentStatus.mockRejectedValueOnce(new Error("network down"));
    renderPanel("/app/admin/payouts");
    await screen.findByText("Creator One · $100.00");

    const processingButton = screen.getByRole("button", { name: /^mark processing$/i });
    await user.click(processingButton);

    await waitFor(() => expect(processingButton).not.toBeDisabled());
  });

  it("only disables the row currently being acted on, not every row", async () => {
    const user = userEvent.setup();
    mockedService.listPayments.mockResolvedValueOnce(
      page([payment(), payment({ id: "p2", creatorProfile: { id: "creator-2", displayName: "Creator Two" } })]),
    );
    mockedService.updatePaymentStatus.mockReturnValueOnce(new Promise(() => {}));
    renderPanel("/app/admin/payouts");
    await screen.findByText("Creator One · $100.00");

    const processingButtons = screen.getAllByRole("button", { name: /^mark processing$/i });
    await user.click(processingButtons[0]);

    await waitFor(() => expect(processingButtons[0]).toBeDisabled());
    expect(processingButtons[1]).not.toBeDisabled();
  });
});

describe("AdminPaymentsPanel: reliability (error/retry)", () => {
  it("shows a retry-able error state (not a stuck skeleton or plain empty list) when the initial load fails", async () => {
    mockedService.listPayments.mockRejectedValueOnce(new Error("network down"));
    renderPanel("/app/admin/payouts");

    expect(await screen.findByText("Couldn't load payment records")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText("No payment records")).not.toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("retry re-calls the list request and renders payments on success", async () => {
    const user = userEvent.setup();
    mockedService.listPayments.mockRejectedValueOnce(new Error("network down"));
    renderPanel("/app/admin/payouts");
    await screen.findByText("Couldn't load payment records");

    mockedService.listPayments.mockResolvedValueOnce(page([payment()]));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Creator One · $100.00")).toBeInTheDocument());
    expect(mockedService.listPayments).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedService.listPayments.mockRejectedValueOnce(new Error("first failure"));
    renderPanel("/app/admin/payouts");
    await screen.findByText("Couldn't load payment records");

    mockedService.listPayments.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedService.listPayments).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load payment records")).toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });

  it("never leaves a stuck skeleton/spinner once a failed initial load settles", async () => {
    mockedService.listPayments.mockRejectedValueOnce(new Error("network down"));
    renderPanel("/app/admin/payouts");

    await screen.findByText("Couldn't load payment records");
    expect(document.querySelectorAll(".animate-pulse").length).toBe(0);
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });
});
