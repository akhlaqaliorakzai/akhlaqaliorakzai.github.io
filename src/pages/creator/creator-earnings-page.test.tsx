import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CreatorEarningsPage from "./creator-earnings-page";
import { creatorFinanceService } from "@/services/creator-finance.service";
import type { EarningsSummary, Payment } from "@/types/finance";

vi.mock("@/services/creator-finance.service", () => ({
  creatorFinanceService: {
    getEarningsSummary: vi.fn(),
    listPayments: vi.fn(),
  },
}));

const mockedFinance = vi.mocked(creatorFinanceService);

function payment(overrides: Partial<Payment> = {}): Payment {
  return {
    id: "pay-1",
    creatorProfileId: "creator-1",
    walletId: null,
    amountCents: 1000,
    currency: "USD",
    description: "Test payment",
    status: "PAID",
    txReference: null,
    createdByUserId: "admin-1",
    statusUpdatedByUserId: null,
    statusUpdatedAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

beforeEach(() => {
  mockedFinance.getEarningsSummary.mockReset();
  mockedFinance.listPayments.mockReset();
});

describe("CreatorEarningsPage: per-currency summary", () => {
  it("renders a separate group, with its own formatted total, for each currency — never a combined figure", async () => {
    const summary: EarningsSummary = [
      { currency: "EUR", totalPaidCents: 5_000, pendingCount: 1, processingCount: 0, failedCount: 0 },
      { currency: "USD", totalPaidCents: 10_000, pendingCount: 0, processingCount: 2, failedCount: 1 },
    ];
    mockedFinance.getEarningsSummary.mockResolvedValue(summary);
    mockedFinance.listPayments.mockResolvedValue([
      payment({ id: "p1", currency: "USD", amountCents: 10_000 }),
      payment({ id: "p2", currency: "EUR", amountCents: 5_000 }),
    ]);

    render(<CreatorEarningsPage />);

    expect(await screen.findByText("USD")).toBeInTheDocument();
    expect(screen.getByText("EUR")).toBeInTheDocument();
    // Each total appears twice: once in its currency's stat tile, once in
    // the matching payment-history row — never combined into one figure.
    expect(screen.getAllByText("$100.00")).toHaveLength(2);
    expect(screen.getAllByText("€50.00")).toHaveLength(2);
    // A combined 150.00 figure (the pre-fix bug) must never appear.
    expect(screen.queryByText(/150\.00/)).not.toBeInTheDocument();
  });

  it("shows currency-specific pending, processing and failed counts, not just the paid total", async () => {
    const summary: EarningsSummary = [
      { currency: "USD", totalPaidCents: 0, pendingCount: 3, processingCount: 2, failedCount: 1 },
    ];
    mockedFinance.getEarningsSummary.mockResolvedValue(summary);
    mockedFinance.listPayments.mockResolvedValue([]);

    render(<CreatorEarningsPage />);

    await screen.findByText("USD");
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
  });

  it("renders no currency-summary section at all when there are no payment records", async () => {
    mockedFinance.getEarningsSummary.mockResolvedValue([]);
    mockedFinance.listPayments.mockResolvedValue([]);

    render(<CreatorEarningsPage />);

    expect(await screen.findByText("No payment records yet")).toBeInTheDocument();
    expect(screen.queryByText("Total paid")).not.toBeInTheDocument();
  });
});

describe("CreatorEarningsPage: reliability (loading/error/retry)", () => {
  it("shows an error state, not the empty state, when the summary request fails", async () => {
    mockedFinance.getEarningsSummary.mockRejectedValueOnce(new Error("boom"));
    mockedFinance.listPayments.mockResolvedValueOnce([]);

    render(<CreatorEarningsPage />);

    expect(await screen.findByText("Couldn't load your earnings")).toBeInTheDocument();
    expect(screen.queryByText("No payment records yet")).not.toBeInTheDocument();
    expect(screen.queryByText(/boom/i)).not.toBeInTheDocument();
  });

  it("shows an error state when the payments request fails even though the summary succeeded", async () => {
    mockedFinance.getEarningsSummary.mockResolvedValueOnce([]);
    mockedFinance.listPayments.mockRejectedValueOnce(new Error("boom"));

    render(<CreatorEarningsPage />);

    expect(await screen.findByText("Couldn't load your earnings")).toBeInTheDocument();
  });

  it("retry re-fetches both requests and restores the normal page on success", async () => {
    const user = userEvent.setup();
    mockedFinance.getEarningsSummary.mockRejectedValueOnce(new Error("boom"));
    mockedFinance.listPayments.mockResolvedValueOnce([]);
    render(<CreatorEarningsPage />);
    await screen.findByText("Couldn't load your earnings");

    mockedFinance.getEarningsSummary.mockResolvedValueOnce([]);
    mockedFinance.listPayments.mockResolvedValueOnce([]);
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("No payment records yet")).toBeInTheDocument());
    expect(mockedFinance.getEarningsSummary).toHaveBeenCalledTimes(2);
    expect(mockedFinance.listPayments).toHaveBeenCalledTimes(2);
  });
});
