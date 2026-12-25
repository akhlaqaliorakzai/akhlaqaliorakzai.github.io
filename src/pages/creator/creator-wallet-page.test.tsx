import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CreatorWalletPage from "./creator-wallet-page";
import { creatorFinanceService } from "@/services/creator-finance.service";
import type { Wallet } from "@/types/finance";

vi.mock("@/services/creator-finance.service", () => ({
  creatorFinanceService: {
    listWallets: vi.fn(),
    createWallet: vi.fn(),
    updateWallet: vi.fn(),
    deleteWallet: vi.fn(),
  },
}));

const mockedFinance = vi.mocked(creatorFinanceService);

function wallet(overrides: Partial<Wallet> = {}): Wallet {
  return {
    id: "wallet-1",
    creatorProfileId: "creator-1",
    address: "0x1234567890abcdef1234567890abcdef12345678",
    network: "BEP20",
    label: "Main",
    isPrimary: true,
    verificationStatus: "UNVERIFIED",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

beforeEach(() => {
  mockedFinance.listWallets.mockReset();
});

describe("CreatorWalletPage: successful loading unchanged", () => {
  it("renders the existing wallet list on success", async () => {
    mockedFinance.listWallets.mockResolvedValueOnce([wallet()]);
    render(<CreatorWalletPage />);
    expect(await screen.findByText("Main")).toBeInTheDocument();
  });

  it("renders the existing empty state when there are genuinely no wallets", async () => {
    mockedFinance.listWallets.mockResolvedValueOnce([]);
    render(<CreatorWalletPage />);
    expect(await screen.findByText("No wallets yet")).toBeInTheDocument();
  });
});

describe("CreatorWalletPage: reliability (loading/error/retry)", () => {
  it("shows an error state, not the empty state, when the request fails", async () => {
    mockedFinance.listWallets.mockRejectedValueOnce(new Error("network error"));
    render(<CreatorWalletPage />);

    expect(await screen.findByText("Couldn't load your wallets")).toBeInTheDocument();
    expect(screen.queryByText("No wallets yet")).not.toBeInTheDocument();
    expect(screen.queryByText(/network error/i)).not.toBeInTheDocument();
  });

  it("retry re-calls listWallets and restores the normal page on success", async () => {
    const user = userEvent.setup();
    mockedFinance.listWallets.mockRejectedValueOnce(new Error("down"));
    render(<CreatorWalletPage />);
    await screen.findByText("Couldn't load your wallets");

    mockedFinance.listWallets.mockResolvedValueOnce([wallet({ label: "Recovered Wallet" })]);
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Recovered Wallet")).toBeInTheDocument());
    expect(mockedFinance.listWallets).toHaveBeenCalledTimes(2);
  });

  it("repeated failures keep the retry-able error state visible, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedFinance.listWallets.mockRejectedValueOnce(new Error("first"));
    render(<CreatorWalletPage />);
    await screen.findByText("Couldn't load your wallets");

    mockedFinance.listWallets.mockRejectedValueOnce(new Error("second"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedFinance.listWallets).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load your wallets")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });
});
