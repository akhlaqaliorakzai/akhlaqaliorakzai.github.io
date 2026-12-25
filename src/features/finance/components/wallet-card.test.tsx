import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { WalletCard } from "./wallet-card";
import type { Wallet } from "@/types/finance";

vi.mock("@/services/creator-finance.service", () => ({
  creatorFinanceService: { updateWallet: vi.fn(), deleteWallet: vi.fn() },
}));

function wallet(overrides: Partial<Wallet> = {}): Wallet {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    creatorProfileId: "22222222-2222-4222-8222-222222222222",
    address: "0x1234567890abcdef1234567890abcdef12345678",
    network: "ETHEREUM",
    label: "Main wallet",
    isPrimary: false,
    verificationStatus: "UNVERIFIED",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("WalletCard: removal confirmation copy", () => {
  it("warns about losing primary status when removing the primary wallet", async () => {
    const user = userEvent.setup();
    render(<WalletCard wallet={wallet({ isPrimary: true })} onUpdated={vi.fn()} onRemoved={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /remove/i }));

    expect(await screen.findByText(/this is your primary wallet/i)).toBeInTheDocument();
    expect(screen.getByText(/you'll need to pick a new primary yourself afterward/i)).toBeInTheDocument();
  });

  it("uses the shorter, non-primary copy for a non-primary wallet", async () => {
    const user = userEvent.setup();
    render(<WalletCard wallet={wallet({ isPrimary: false })} onUpdated={vi.fn()} onRemoved={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /remove/i }));

    expect(await screen.findByText(/you can add it back later/i)).toBeInTheDocument();
    expect(screen.queryByText(/this is your primary wallet/i)).not.toBeInTheDocument();
  });
});
