import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AdminBrandsPage from "./admin-brands-page";
import { adminDirectoryService, type AdminBrandListItem } from "@/services/admin-directory.service";
import type { AdminBrandInvitation } from "@/types/admin-account";
import type { PaginatedResult } from "@/types/campaign-management";

vi.mock("@/services/admin-directory.service", () => ({
  adminDirectoryService: {
    searchBrands: vi.fn(),
    listBrandInvitations: vi.fn(),
    revokeBrandInvitation: vi.fn(),
    setBrandActiveStatus: vi.fn(),
    createBrandInvitation: vi.fn(),
  },
}));

const mockedService = vi.mocked(adminDirectoryService);

function brand(overrides: Partial<AdminBrandListItem> = {}): AdminBrandListItem {
  return {
    id: "b1",
    companyName: "Acme Co",
    contactName: "Jane Doe",
    user: { email: "jane@acme.example", isActive: true, createdAt: "2026-01-01T00:00:00.000Z" },
    ...overrides,
  };
}

function page(items: AdminBrandListItem[], overrides: Partial<PaginatedResult<AdminBrandListItem>> = {}): PaginatedResult<AdminBrandListItem> {
  return { items, page: 1, pageSize: 20, total: items.length, totalPages: 1, ...overrides };
}

beforeEach(() => {
  mockedService.searchBrands.mockReset();
  mockedService.listBrandInvitations.mockReset().mockResolvedValue({ invitations: [] });
  mockedService.revokeBrandInvitation.mockReset();
  mockedService.setBrandActiveStatus.mockReset();
});

describe("AdminBrandsPage: search and results rendering", () => {
  it("loads and renders brands with no search term", async () => {
    mockedService.searchBrands.mockResolvedValueOnce(page([brand()]));
    render(<AdminBrandsPage />);

    expect(await screen.findByText("Acme Co")).toBeInTheDocument();
    expect(mockedService.searchBrands).toHaveBeenCalledWith({ search: undefined, page: 1, pageSize: 20 });
  });

  it("searches as the user types and resets to page 1", async () => {
    const user = userEvent.setup();
    mockedService.searchBrands.mockResolvedValueOnce(page([brand()]));
    render(<AdminBrandsPage />);
    await screen.findByText("Acme Co");

    // Each keystroke re-fires the search effect (no debounce, same as the
    // Creators directory) — a persistent mock answers every one of those
    // intermediate calls, not just the final one.
    mockedService.searchBrands.mockResolvedValue(page([brand({ id: "b2", companyName: "Zenith Inc" })]));
    await user.type(screen.getByPlaceholderText(/search by company/i), "Zenith");

    await waitFor(() =>
      expect(mockedService.searchBrands).toHaveBeenLastCalledWith({ search: "Zenith", page: 1, pageSize: 20 }),
    );
    expect(await screen.findByText("Zenith Inc")).toBeInTheDocument();
  });

  it("shows a search-specific empty state when a search term matches nothing", async () => {
    const user = userEvent.setup();
    mockedService.searchBrands.mockResolvedValueOnce(page([brand()]));
    render(<AdminBrandsPage />);
    await screen.findByText("Acme Co");

    mockedService.searchBrands.mockResolvedValue(page([]));
    await user.type(screen.getByPlaceholderText(/search by company/i), "nomatch");

    expect(await screen.findByText("No brands match that search")).toBeInTheDocument();
  });

  it("shows the original friendly empty state when there are no brands at all (no search term)", async () => {
    mockedService.searchBrands.mockResolvedValueOnce(page([]));
    render(<AdminBrandsPage />);

    expect(await screen.findByText("No brands yet")).toBeInTheDocument();
    expect(screen.getByText("Invite one below to get started.")).toBeInTheDocument();
  });
});

describe("AdminBrandsPage: pagination", () => {
  it("renders pagination controls and requests the next page", async () => {
    const user = userEvent.setup();
    mockedService.searchBrands.mockResolvedValueOnce(page([brand()], { totalPages: 3 }));
    render(<AdminBrandsPage />);
    await screen.findByText("Acme Co");

    mockedService.searchBrands.mockResolvedValueOnce(page([brand({ id: "b2" })], { page: 2, totalPages: 3 }));
    await user.click(screen.getByRole("button", { name: /next/i }));

    await waitFor(() =>
      expect(mockedService.searchBrands).toHaveBeenLastCalledWith({ search: undefined, page: 2, pageSize: 20 }),
    );
  });
});

describe("AdminBrandsPage: brand-load failure and retry", () => {
  it("shows an error state with a Retry action when the initial brand search fails, never stuck loading", async () => {
    mockedService.searchBrands.mockRejectedValueOnce(new Error("network down"));
    render(<AdminBrandsPage />);

    expect(await screen.findByText("Couldn't load brands")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText("Acme Co")).not.toBeInTheDocument();
  });

  it("retry re-calls the brand search and restores the normal list on success", async () => {
    const user = userEvent.setup();
    mockedService.searchBrands.mockRejectedValueOnce(new Error("network down"));
    render(<AdminBrandsPage />);
    await screen.findByText("Couldn't load brands");

    mockedService.searchBrands.mockResolvedValueOnce(page([brand()]));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Acme Co")).toBeInTheDocument());
  });
});

describe("AdminBrandsPage: invitation-load failure and retry (independent of brand state)", () => {
  it("a failed invitation load doesn't block the brand list from rendering, and shows its own retry action", async () => {
    mockedService.searchBrands.mockResolvedValueOnce(page([brand()]));
    mockedService.listBrandInvitations.mockReset().mockRejectedValueOnce(new Error("network down"));
    render(<AdminBrandsPage />);

    expect(await screen.findByText("Acme Co")).toBeInTheDocument();
    expect(await screen.findByText("Couldn't load invitations")).toBeInTheDocument();
  });

  it("retrying the invitation load restores the list on success", async () => {
    const user = userEvent.setup();
    mockedService.searchBrands.mockResolvedValueOnce(page([brand()]));
    mockedService.listBrandInvitations.mockReset().mockRejectedValueOnce(new Error("network down"));
    render(<AdminBrandsPage />);
    await screen.findByText("Couldn't load invitations");

    const invitation: AdminBrandInvitation = {
      id: "inv1",
      email: "invitee@example.com",
      companyName: "Invitee Co",
      contactName: "Ivan",
      status: "PENDING",
      expiresAt: "2099-01-01T00:00:00.000Z",
      acceptedAt: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      referredByCreatorId: null,
      referredByCreator: null,
      expired: false,
    };
    mockedService.listBrandInvitations.mockResolvedValueOnce({ invitations: [invitation] });
    await user.click(screen.getByRole("button", { name: /retry/i }));

    expect(await screen.findByText("Invitee Co")).toBeInTheDocument();
  });
});

describe("AdminBrandsPage: existing account-status and invitation functionality remain intact", () => {
  it("still renders the active/deactivated badge and status toggle per brand", async () => {
    mockedService.searchBrands.mockResolvedValueOnce(page([brand({ user: { email: "jane@acme.example", isActive: true, createdAt: "2026-01-01T00:00:00.000Z" } })]));
    render(<AdminBrandsPage />);

    await screen.findByText("Acme Co");
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /deactivate/i })).toBeInTheDocument();
  });

  it("still renders existing invitations with a Revoke action for pending ones", async () => {
    mockedService.searchBrands.mockResolvedValueOnce(page([brand()]));
    mockedService.listBrandInvitations.mockReset().mockResolvedValueOnce({
      invitations: [
        {
          id: "inv1",
          email: "invitee@example.com",
          companyName: "Invitee Co",
          contactName: "Ivan",
          status: "PENDING",
          expiresAt: "2099-01-01T00:00:00.000Z",
          acceptedAt: null,
          createdAt: "2026-01-01T00:00:00.000Z",
          referredByCreatorId: null,
          referredByCreator: null,
          expired: false,
        },
      ],
    });
    render(<AdminBrandsPage />);

    expect(await screen.findByText("Invitee Co")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /revoke/i })).toBeInTheDocument();
  });

  it("still renders the 'Invite a brand' trigger", async () => {
    mockedService.searchBrands.mockResolvedValueOnce(page([brand()]));
    render(<AdminBrandsPage />);
    await screen.findByText("Acme Co");

    expect(screen.getByRole("button", { name: /invite a brand/i })).toBeInTheDocument();
  });
});
