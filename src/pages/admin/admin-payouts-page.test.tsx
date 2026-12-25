import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import AdminPayoutsPage from "./admin-payouts-page";
import { adminFinanceService } from "@/services/admin-finance.service";

vi.mock("@/services/admin-finance.service", () => ({
  adminFinanceService: {
    listPayments: vi.fn(),
    listWallets: vi.fn(),
    createPayment: vi.fn(),
    updatePaymentStatus: vi.fn(),
  },
}));

const mockedService = vi.mocked(adminFinanceService);

function renderAt(initialPath: string) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AdminPayoutsPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedService.listPayments.mockReset().mockResolvedValue({ items: [], page: 1, pageSize: 20, total: 0, totalPages: 1 });
  mockedService.listWallets.mockReset().mockResolvedValue({ items: [], page: 1, pageSize: 20, total: 0, totalPages: 1 });
});

describe("AdminPayoutsPage: tab deep-linking via ?tab=, needed for APP_ROUTES.admin.walletsForCreator", () => {
  it("defaults to the Payment records tab with no ?tab= param", async () => {
    renderAt("/app/admin/payouts");
    await screen.findByText("No payment records");
    expect(mockedService.listPayments).toHaveBeenCalled();
    expect(mockedService.listWallets).not.toHaveBeenCalled();
  });

  it("opens directly on Creator wallets when ?tab=wallets (what walletsForCreator links to)", async () => {
    renderAt("/app/admin/payouts?tab=wallets&creatorProfileId=creator-1");
    await screen.findByText("No wallets on file");
    expect(mockedService.listWallets).toHaveBeenCalledWith({ creatorProfileId: "creator-1", page: 1, pageSize: 20 });
    expect(mockedService.listPayments).not.toHaveBeenCalled();
  });

  it("falls back to Payment records for an unrecognized tab value", async () => {
    renderAt("/app/admin/payouts?tab=not-a-real-tab");
    await screen.findByText("No payment records");
  });

  it("manually switching tabs preserves an existing creatorProfileId filter in the URL", async () => {
    const user = userEvent.setup();
    renderAt("/app/admin/payouts?creatorProfileId=creator-1");
    await screen.findByText("No payment records");
    expect(mockedService.listPayments).toHaveBeenCalledWith({
      status: undefined,
      creatorProfileId: "creator-1",
      page: 1,
      pageSize: 20,
    });

    await user.click(screen.getByRole("tab", { name: "Creator wallets" }));
    await screen.findByText("No wallets on file");
    expect(mockedService.listWallets).toHaveBeenCalledWith({ creatorProfileId: "creator-1", page: 1, pageSize: 20 });
  });
});
