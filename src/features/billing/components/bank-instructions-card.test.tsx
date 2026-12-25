import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BankInstructionsCard } from "./bank-instructions-card";
import { brandBillingService } from "@/services/brand-billing.service";
import type { BankInstructions } from "@/types/billing";

vi.mock("@/services/brand-billing.service", () => ({
  brandBillingService: { bankInstructionsFor: vi.fn() },
}));

const mockedService = vi.mocked(brandBillingService);

function instructions(overrides: Partial<BankInstructions> = {}): BankInstructions {
  return {
    id: "bank-1",
    currency: "USD",
    bankName: "First National Bank",
    accountTitle: "Creator League Inc.",
    accountNumber: "1234567890",
    iban: null,
    swiftBic: null,
    bankCountry: "United States",
    additionalInstructions: null,
    isActive: true,
    updatedByUserId: "admin-1",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

beforeEach(() => {
  mockedService.bankInstructionsFor.mockReset();
});

describe("BankInstructionsCard: loading", () => {
  it("renders nothing (no error, no empty state) before the request resolves", () => {
    mockedService.bankInstructionsFor.mockReturnValueOnce(new Promise(() => {}));
    const { container } = render(<BankInstructionsCard currency="USD" />);

    expect(container).toBeEmptyDOMElement();
  });
});

describe("BankInstructionsCard: successful loading (unchanged)", () => {
  it("renders the bank details once the request resolves", async () => {
    mockedService.bankInstructionsFor.mockResolvedValueOnce({ instructions: instructions() });
    render(<BankInstructionsCard currency="USD" />);

    expect(await screen.findByText("Bank transfer instructions")).toBeInTheDocument();
    expect(screen.getByText("First National Bank")).toBeInTheDocument();
    expect(screen.getByText("1234567890")).toBeInTheDocument();
  });

  it("renders optional IBAN/SWIFT/additional-instructions fields only when present", async () => {
    mockedService.bankInstructionsFor.mockResolvedValueOnce({
      instructions: instructions({ iban: "US00BANK0000000000", swiftBic: "BANKUS00", additionalInstructions: "Include invoice number in memo." }),
    });
    render(<BankInstructionsCard currency="USD" />);

    expect(await screen.findByText("US00BANK0000000000")).toBeInTheDocument();
    expect(screen.getByText("BANKUS00")).toBeInTheDocument();
    expect(screen.getByText("Include invoice number in memo.")).toBeInTheDocument();
  });
});

describe("BankInstructionsCard: legitimate absence of instructions (unchanged, not an error)", () => {
  it("shows 'Payment instructions unavailable' when the backend returns a null instructions value", async () => {
    mockedService.bankInstructionsFor.mockResolvedValueOnce({ instructions: null });
    render(<BankInstructionsCard currency="EUR" />);

    expect(await screen.findByText("Payment instructions unavailable")).toBeInTheDocument();
    expect(screen.getByText(/EUR haven't been configured yet/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /retry/i })).not.toBeInTheDocument();
  });
});

describe("BankInstructionsCard: reliability (initial load error/retry)", () => {
  it("shows a retry-able error state, not silence, on a network failure", async () => {
    mockedService.bankInstructionsFor.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    render(<BankInstructionsCard currency="USD" />);

    expect(await screen.findByText("Couldn't load payment instructions")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText(/failed to fetch/i)).not.toBeInTheDocument();
  });

  it("shows a retry-able error state on an HTTP 500", async () => {
    mockedService.bankInstructionsFor.mockRejectedValueOnce(new Error("Internal error"));
    render(<BankInstructionsCard currency="USD" />);

    expect(await screen.findByText("Couldn't load payment instructions")).toBeInTheDocument();
    expect(screen.queryByText(/internal error/i)).not.toBeInTheDocument();
  });

  it("never confuses a genuine failure with the legitimate 'unavailable' state", async () => {
    mockedService.bankInstructionsFor.mockRejectedValueOnce(new Error("down"));
    render(<BankInstructionsCard currency="USD" />);

    await screen.findByText("Couldn't load payment instructions");
    expect(screen.queryByText("Payment instructions unavailable")).not.toBeInTheDocument();
  });

  it("retry re-calls the request and renders the instructions on success", async () => {
    const user = userEvent.setup();
    mockedService.bankInstructionsFor.mockRejectedValueOnce(new Error("down"));
    render(<BankInstructionsCard currency="USD" />);
    await screen.findByText("Couldn't load payment instructions");

    mockedService.bankInstructionsFor.mockResolvedValueOnce({ instructions: instructions() });
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Bank transfer instructions")).toBeInTheDocument());
    expect(mockedService.bankInstructionsFor).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state", async () => {
    const user = userEvent.setup();
    mockedService.bankInstructionsFor.mockRejectedValueOnce(new Error("first failure"));
    render(<BankInstructionsCard currency="USD" />);
    await screen.findByText("Couldn't load payment instructions");

    mockedService.bankInstructionsFor.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedService.bankInstructionsFor).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load payment instructions")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("disables the retry button while a retry is pending, so a duplicate click never issues a second concurrent request", async () => {
    const user = userEvent.setup();
    mockedService.bankInstructionsFor.mockRejectedValueOnce(new Error("down"));
    render(<BankInstructionsCard currency="USD" />);
    await screen.findByText("Couldn't load payment instructions");

    mockedService.bankInstructionsFor.mockReturnValueOnce(new Promise(() => {}));
    const retryButton = screen.getByRole("button", { name: /retry/i });
    await user.click(retryButton);
    await waitFor(() => expect(retryButton).toBeDisabled());

    await user.click(retryButton);

    expect(mockedService.bankInstructionsFor).toHaveBeenCalledTimes(2);
  });
});

describe("BankInstructionsCard: currency changes and stale-response protection", () => {
  it("re-fetches with the new currency when the currency prop changes", async () => {
    mockedService.bankInstructionsFor.mockResolvedValueOnce({ instructions: instructions({ currency: "USD" }) });
    const { rerender } = render(<BankInstructionsCard currency="USD" />);
    await screen.findByText("Bank transfer instructions");

    mockedService.bankInstructionsFor.mockResolvedValueOnce({ instructions: null });
    rerender(<BankInstructionsCard currency="EUR" />);

    await waitFor(() => expect(mockedService.bankInstructionsFor).toHaveBeenLastCalledWith("EUR"));
    expect(await screen.findByText(/EUR haven't been configured yet/i)).toBeInTheDocument();
  });

  it("never shows the previous currency's instructions while the new currency is still loading", async () => {
    mockedService.bankInstructionsFor.mockResolvedValueOnce({ instructions: instructions({ currency: "USD" }) });
    const { rerender, container } = render(<BankInstructionsCard currency="USD" />);
    await screen.findByText("Bank transfer instructions");

    mockedService.bankInstructionsFor.mockReturnValueOnce(new Promise(() => {}));
    rerender(<BankInstructionsCard currency="EUR" />);

    // Mid-flight for EUR: renders nothing, never the stale USD details.
    expect(container).toBeEmptyDOMElement();
  });

  it("does not let a slow, now-stale response for the previous currency overwrite the newer currency's instructions", async () => {
    let resolveFirst!: (value: { instructions: BankInstructions | null }) => void;
    const pendingFirst = new Promise<{ instructions: BankInstructions | null }>((resolve) => {
      resolveFirst = resolve;
    });
    mockedService.bankInstructionsFor.mockReturnValueOnce(pendingFirst);
    mockedService.bankInstructionsFor.mockResolvedValueOnce({
      instructions: instructions({ currency: "EUR", bankName: "Euro Bank" }),
    });

    const { rerender } = render(<BankInstructionsCard currency="USD" />);
    rerender(<BankInstructionsCard currency="EUR" />);

    await screen.findByText("Euro Bank");

    // The slow USD response finally resolves — it must be discarded, not
    // overwrite EUR's already-rendered, newer instructions.
    resolveFirst({ instructions: instructions({ currency: "USD", bankName: "Stale USD Bank" }) });

    await waitFor(() => expect(mockedService.bankInstructionsFor).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Euro Bank")).toBeInTheDocument();
    expect(screen.queryByText("Stale USD Bank")).not.toBeInTheDocument();
  });
});
