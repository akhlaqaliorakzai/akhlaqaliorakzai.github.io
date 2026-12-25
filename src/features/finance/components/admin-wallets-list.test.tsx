import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AdminWalletsList } from "./admin-wallets-list";
import { adminFinanceService } from "@/services/admin-finance.service";
import type { AdminWallet } from "@/types/finance";
import type { PaginatedResult } from "@/types/campaign-management";

vi.mock("@/services/admin-finance.service", () => ({
  adminFinanceService: { listWallets: vi.fn() },
}));

const mockedService = vi.mocked(adminFinanceService);

function wallet(overrides: Partial<AdminWallet> = {}): AdminWallet {
  return {
    id: "w1",
    creatorProfileId: "creator-1",
    address: "0xabc123",
    network: "BEP20",
    label: null,
    isPrimary: true,
    verificationStatus: "UNVERIFIED",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    creatorProfile: { id: "creator-1", displayName: "Creator One" },
    ...overrides,
  };
}

function page(items: AdminWallet[], overrides: Partial<PaginatedResult<AdminWallet>> = {}): PaginatedResult<AdminWallet> {
  return { items, page: 1, pageSize: 20, total: items.length, totalPages: 1, ...overrides };
}

function renderList(initialEntry: string) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/app/admin/payouts" element={<AdminWalletsList />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedService.listWallets.mockReset();
});

describe("AdminWalletsList: creator filter from the URL", () => {
  it("initializes with no creator filter when the URL has none (prior behavior unchanged)", async () => {
    mockedService.listWallets.mockResolvedValueOnce(page([wallet()]));
    renderList("/app/admin/payouts");

    await screen.findByText("Creator One");
    expect(mockedService.listWallets).toHaveBeenCalledWith({ creatorProfileId: undefined, page: 1, pageSize: 20 });
    expect(screen.queryByText("Showing wallets for one creator.")).not.toBeInTheDocument();
  });

  it("initializes the creator filter from a creatorProfileId query param, and shows the filtered-view banner", async () => {
    mockedService.listWallets.mockResolvedValueOnce(page([wallet()]));
    renderList("/app/admin/payouts?tab=wallets&creatorProfileId=creator-1");

    await screen.findByText("Creator One");
    expect(mockedService.listWallets).toHaveBeenCalledWith({ creatorProfileId: "creator-1", page: 1, pageSize: 20 });
    expect(screen.getByText("Showing wallets for one creator.")).toBeInTheDocument();
  });

  it("supports direct navigation and a simulated browser refresh (remount) with the same query param", async () => {
    mockedService.listWallets.mockResolvedValueOnce(page([wallet()]));
    const { unmount } = renderList("/app/admin/payouts?tab=wallets&creatorProfileId=creator-1");
    await screen.findByText("Creator One");
    unmount();

    mockedService.listWallets.mockResolvedValueOnce(page([wallet()]));
    renderList("/app/admin/payouts?tab=wallets&creatorProfileId=creator-1");
    await screen.findByText("Creator One");

    expect(mockedService.listWallets).toHaveBeenLastCalledWith({ creatorProfileId: "creator-1", page: 1, pageSize: 20 });
  });

  it("clearing the creator filter removes the restriction and re-fetches unfiltered", async () => {
    const user = userEvent.setup();
    mockedService.listWallets.mockResolvedValueOnce(page([wallet()]));
    renderList("/app/admin/payouts?tab=wallets&creatorProfileId=creator-1");
    await screen.findByText("Showing wallets for one creator.");

    mockedService.listWallets.mockResolvedValueOnce(
      page([wallet(), wallet({ id: "w2", creatorProfileId: "creator-2", creatorProfile: { id: "creator-2", displayName: "Creator Two" } })]),
    );
    await user.click(screen.getByRole("button", { name: /clear filter/i }));

    await waitFor(() =>
      expect(mockedService.listWallets).toHaveBeenLastCalledWith({ creatorProfileId: undefined, page: 1, pageSize: 20 }),
    );
    expect(screen.queryByText("Showing wallets for one creator.")).not.toBeInTheDocument();
  });

  it("preserves read-only display and existing wallet info (address, network, primary, verification status)", async () => {
    mockedService.listWallets.mockResolvedValueOnce(page([wallet({ isPrimary: true })]));
    renderList("/app/admin/payouts?creatorProfileId=creator-1");

    await screen.findByText("Creator One");
    expect(screen.getByText("Primary")).toBeInTheDocument();
    expect(screen.getByText("0xabc123 (BEP20)")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /edit|remove|delete/i })).not.toBeInTheDocument();
  });
});

describe("AdminWalletsList: loading", () => {
  it("shows a loading skeleton while the initial request is pending", () => {
    mockedService.listWallets.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderList("/app/admin/payouts");

    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
    expect(screen.queryByText("No wallets on file")).not.toBeInTheDocument();
  });
});

describe("AdminWalletsList: successful rendering and empty state", () => {
  it("shows the empty state when there are no wallets", async () => {
    mockedService.listWallets.mockResolvedValueOnce(page([]));
    renderList("/app/admin/payouts");

    expect(await screen.findByText("No wallets on file")).toBeInTheDocument();
  });

  it("renders an unverified wallet's status badge", async () => {
    mockedService.listWallets.mockResolvedValueOnce(page([wallet({ verificationStatus: "UNVERIFIED" })]));
    renderList("/app/admin/payouts");

    await screen.findByText("Creator One");
    expect(screen.getByText("Unverified")).toBeInTheDocument();
  });

  it("renders a verified wallet's status badge", async () => {
    mockedService.listWallets.mockResolvedValueOnce(page([wallet({ verificationStatus: "VERIFIED" })]));
    renderList("/app/admin/payouts");

    await screen.findByText("Creator One");
    expect(screen.getByText("Verified")).toBeInTheDocument();
  });

  it("never renders any wallet mutation control (no edit/verify/delete actions exist)", async () => {
    mockedService.listWallets.mockResolvedValueOnce(page([wallet()]));
    renderList("/app/admin/payouts");

    await screen.findByText("Creator One");
    expect(screen.queryByRole("button", { name: /edit|verify|unverify|delete|remove/i })).not.toBeInTheDocument();
  });
});

describe("AdminWalletsList: reliability (error/retry)", () => {
  it("shows a retry-able error state (not a permanent skeleton) when the initial load fails", async () => {
    mockedService.listWallets.mockRejectedValueOnce(new Error("network down"));
    renderList("/app/admin/payouts");

    expect(await screen.findByText("Couldn't load wallets")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText("No wallets on file")).not.toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("the initial-failure error state still shows the creator-filter banner when one is active", async () => {
    mockedService.listWallets.mockRejectedValueOnce(new Error("network down"));
    renderList("/app/admin/payouts?creatorProfileId=creator-1");

    await screen.findByText("Couldn't load wallets");
    expect(screen.getByText("Showing wallets for one creator.")).toBeInTheDocument();
  });

  it("retry re-calls the list request with the current filter and renders wallets on success", async () => {
    const user = userEvent.setup();
    mockedService.listWallets.mockRejectedValueOnce(new Error("network down"));
    renderList("/app/admin/payouts?creatorProfileId=creator-1");
    await screen.findByText("Couldn't load wallets");

    mockedService.listWallets.mockResolvedValueOnce(page([wallet()]));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Creator One")).toBeInTheDocument());
    expect(mockedService.listWallets).toHaveBeenLastCalledWith({ creatorProfileId: "creator-1", page: 1, pageSize: 20 });
    expect(mockedService.listWallets).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedService.listWallets.mockRejectedValueOnce(new Error("first failure"));
    renderList("/app/admin/payouts");
    await screen.findByText("Couldn't load wallets");

    mockedService.listWallets.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedService.listWallets).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load wallets")).toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });

  it("never leaves a permanent skeleton or stuck spinner once a failed initial load settles", async () => {
    mockedService.listWallets.mockRejectedValueOnce(new Error("network down"));
    renderList("/app/admin/payouts");

    await screen.findByText("Couldn't load wallets");
    expect(document.querySelector(".animate-pulse")).not.toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });

  it("a page-change request failure preserves the previously displayed wallets and shows an inline error with a working retry", async () => {
    const user = userEvent.setup();
    mockedService.listWallets.mockResolvedValueOnce(page([wallet()], { page: 1, totalPages: 2, total: 21 }));
    renderList("/app/admin/payouts");
    await screen.findByText("Creator One");

    mockedService.listWallets.mockRejectedValueOnce(new Error("network down"));
    await user.click(screen.getByRole("button", { name: /next/i }));

    await waitFor(() => expect(screen.getByText(/Couldn't refresh wallets/i)).toBeInTheDocument());
    // The previously loaded row is still visible — not wiped out by the failed page-2 fetch.
    expect(screen.getByText("Creator One")).toBeInTheDocument();

    mockedService.listWallets.mockResolvedValueOnce(
      page([wallet({ id: "w2", creatorProfileId: "creator-2", creatorProfile: { id: "creator-2", displayName: "Creator Two" } })], {
        page: 2,
        totalPages: 2,
        total: 21,
      }),
    );
    await user.click(screen.getAllByRole("button", { name: /^retry$/i })[0]);

    await waitFor(() => expect(screen.getByText("Creator Two")).toBeInTheDocument());
    expect(screen.queryByText(/Couldn't refresh wallets/i)).not.toBeInTheDocument();
  });
});
