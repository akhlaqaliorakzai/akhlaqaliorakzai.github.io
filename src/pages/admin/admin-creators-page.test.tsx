import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import AdminCreatorsPage from "./admin-creators-page";
import { adminDirectoryService } from "@/services/admin-directory.service";
import { APP_ROUTES } from "@/constants/app-routes";
import type { AdminCreatorSearchResult } from "@/types/admin-creator";
import type { PaginatedResult } from "@/types/campaign-management";
import type { CreatorSocialAccount } from "@/types/social";

vi.mock("@/services/admin-directory.service", () => ({
  adminDirectoryService: { searchCreators: vi.fn() },
}));

const mockedService = vi.mocked(adminDirectoryService);

function socialAccount(overrides: Partial<CreatorSocialAccount> = {}): CreatorSocialAccount {
  return {
    id: "acct-1",
    creatorProfileId: "creator-1",
    platform: "YOUTUBE",
    profileUrl: "https://youtube.com/@creator-one",
    isRequired: true,
    status: "SELF_REPORTED",
    platformUserId: null,
    lastSyncedAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function creator(overrides: Partial<AdminCreatorSearchResult> = {}): AdminCreatorSearchResult {
  return {
    id: "creator-1",
    displayName: "Creator One",
    countryRegion: "Canada",
    bio: "A bio.",
    referralCode: "ABC123",
    createdAt: "2026-02-01T00:00:00.000Z",
    updatedAt: "2026-02-01T00:00:00.000Z",
    socialAccounts: [socialAccount()],
    user: { email: "creator-one@example.com", isActive: true, createdAt: "2026-01-01T00:00:00.000Z" },
    ...overrides,
  };
}

function page(items: AdminCreatorSearchResult[], overrides: Partial<PaginatedResult<AdminCreatorSearchResult>> = {}): PaginatedResult<AdminCreatorSearchResult> {
  return { items, page: 1, pageSize: 10, total: items.length, totalPages: 1, ...overrides };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <AdminCreatorsPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedService.searchCreators.mockReset();
});

describe("AdminCreatorsPage: loading", () => {
  it("shows the skeleton while the initial request is pending", () => {
    mockedService.searchCreators.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderPage();

    expect(container.querySelectorAll(".animate-pulse").length).toBeGreaterThan(0);
    expect(screen.queryByText("Creator One")).not.toBeInTheDocument();
  });
});

describe("AdminCreatorsPage: successful rendering", () => {
  it("renders a creator's display name, email, region, joined date, and social-account status badges", async () => {
    mockedService.searchCreators.mockResolvedValueOnce(page([creator()]));
    renderPage();

    expect(await screen.findByText("Creator One")).toBeInTheDocument();
    expect(screen.getByText(/creator-one@example.com/)).toBeInTheDocument();
    expect(screen.getByText(/Canada/)).toBeInTheDocument();
    expect(screen.getByText(/Joined/)).toBeInTheDocument();
    expect(screen.getByText("Self-reported stats on file")).toBeInTheDocument();
  });

  it("falls back to 'Region not set' when countryRegion is null", async () => {
    mockedService.searchCreators.mockResolvedValueOnce(page([creator({ countryRegion: null })]));
    renderPage();

    expect(await screen.findByText(/Region not set/)).toBeInTheDocument();
  });

  it("links each creator row to its admin detail page", async () => {
    mockedService.searchCreators.mockResolvedValueOnce(page([creator({ id: "creator-42" })]));
    renderPage();

    const link = (await screen.findByText("Creator One")).closest("a");
    expect(link).toHaveAttribute("href", APP_ROUTES.admin.creatorDetail("creator-42"));
  });

  it("shows the empty state when no creators match the current filters", async () => {
    mockedService.searchCreators.mockResolvedValueOnce(page([]));
    renderPage();

    expect(await screen.findByText("No creators match those filters")).toBeInTheDocument();
  });
});

describe("AdminCreatorsPage: search, filters, and pagination parameters", () => {
  it("loads with no filters, page 1, and pageSize 10 on first mount", async () => {
    mockedService.searchCreators.mockResolvedValueOnce(page([]));
    renderPage();

    await screen.findByText("No creators match those filters");
    expect(mockedService.searchCreators).toHaveBeenCalledWith({
      search: undefined,
      platform: undefined,
      verificationStatus: undefined,
      page: 1,
      pageSize: 10,
    });
  });

  it("typing a search term sends it as the search parameter", async () => {
    const user = userEvent.setup();
    mockedService.searchCreators.mockResolvedValue(page([]));
    renderPage();
    await screen.findByText("No creators match those filters");

    await user.type(screen.getByPlaceholderText(/search by name or email/i), "ada");

    await waitFor(() =>
      expect(mockedService.searchCreators).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: "ada", page: 1 }),
      ),
    );
  });

  it("selecting a platform filter sends it as the platform parameter", async () => {
    const user = userEvent.setup();
    mockedService.searchCreators.mockResolvedValueOnce(page([]));
    renderPage();
    await screen.findByText("No creators match those filters");

    mockedService.searchCreators.mockResolvedValueOnce(page([]));
    // Neither Select is given an accessible label (no visible <label>, no
    // aria-label), matching the component's actual markup — so the only
    // way to target one is position: platform renders first, verification
    // status second.
    await user.click(screen.getAllByRole("combobox")[0]);
    await user.click(await screen.findByRole("option", { name: "YouTube" }));

    await waitFor(() =>
      expect(mockedService.searchCreators).toHaveBeenLastCalledWith(expect.objectContaining({ platform: "YOUTUBE" })),
    );
  });

  it("selecting a verification-status filter sends it as the verificationStatus parameter", async () => {
    const user = userEvent.setup();
    mockedService.searchCreators.mockResolvedValueOnce(page([]));
    renderPage();
    await screen.findByText("No creators match those filters");

    mockedService.searchCreators.mockResolvedValueOnce(page([]));
    await user.click(screen.getAllByRole("combobox")[1]);
    await user.click(await screen.findByRole("option", { name: "OWNERSHIP_VERIFIED" }));

    await waitFor(() =>
      expect(mockedService.searchCreators).toHaveBeenLastCalledWith(
        expect.objectContaining({ verificationStatus: "OWNERSHIP_VERIFIED" }),
      ),
    );
  });

  it("resets to page 1 whenever the search term changes while on a later page", async () => {
    const user = userEvent.setup();
    mockedService.searchCreators.mockResolvedValueOnce(page([creator()], { page: 1, totalPages: 2, total: 11 }));
    renderPage();
    await screen.findByText("Creator One");

    mockedService.searchCreators.mockResolvedValueOnce(
      page([creator({ id: "creator-2", displayName: "Creator Two" })], { page: 2, totalPages: 2, total: 11 }),
    );
    await user.click(screen.getByRole("button", { name: /next/i }));
    await waitFor(() => expect(mockedService.searchCreators).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
    await screen.findByText("Creator Two");

    mockedService.searchCreators.mockResolvedValueOnce(page([]));
    await user.type(screen.getByPlaceholderText(/search by name or email/i), "x");

    await waitFor(() => expect(mockedService.searchCreators).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, search: "x" })));
  });

  it("resets to page 1 whenever the platform filter changes while on a later page", async () => {
    const user = userEvent.setup();
    mockedService.searchCreators.mockResolvedValueOnce(page([creator()], { page: 1, totalPages: 2, total: 11 }));
    renderPage();
    await screen.findByText("Creator One");

    mockedService.searchCreators.mockResolvedValueOnce(
      page([creator({ id: "creator-2", displayName: "Creator Two" })], { page: 2, totalPages: 2, total: 11 }),
    );
    await user.click(screen.getByRole("button", { name: /next/i }));
    await waitFor(() => expect(mockedService.searchCreators).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
    await screen.findByText("Creator Two");

    mockedService.searchCreators.mockResolvedValueOnce(page([]));
    await user.click(screen.getAllByRole("combobox")[0]);
    await user.click(await screen.findByRole("option", { name: "YouTube" }));

    await waitFor(() =>
      expect(mockedService.searchCreators).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, platform: "YOUTUBE" })),
    );
  });

  it("changing page sends the new page number while preserving the current search term", async () => {
    const user = userEvent.setup();
    mockedService.searchCreators.mockResolvedValueOnce(page([creator()], { page: 1, totalPages: 2, total: 11 }));
    renderPage();
    await screen.findByText("Creator One");

    mockedService.searchCreators.mockResolvedValueOnce(page([creator({ id: "creator-2", displayName: "Creator Two" })], { page: 2, totalPages: 2, total: 11 }));
    await user.click(screen.getByRole("button", { name: /next/i }));

    await waitFor(() => expect(screen.getByText("Creator Two")).toBeInTheDocument());
    expect(mockedService.searchCreators).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2, search: undefined, pageSize: 10 }),
    );
  });
});

describe("AdminCreatorsPage: reliability (error/retry)", () => {
  it("shows a retry-able error state (not a stuck skeleton or plain empty list) when the initial load fails", async () => {
    mockedService.searchCreators.mockRejectedValueOnce(new Error("network down"));
    renderPage();

    expect(await screen.findByText("Couldn't load creators")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText("No creators match those filters")).not.toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("retry re-calls the search request with the current filters and restores the list on success", async () => {
    const user = userEvent.setup();
    mockedService.searchCreators.mockRejectedValueOnce(new Error("network down"));
    renderPage();
    await screen.findByText("Couldn't load creators");

    mockedService.searchCreators.mockResolvedValueOnce(page([creator()]));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Creator One")).toBeInTheDocument());
    expect(mockedService.searchCreators).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedService.searchCreators.mockRejectedValueOnce(new Error("first failure"));
    renderPage();
    await screen.findByText("Couldn't load creators");

    mockedService.searchCreators.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedService.searchCreators).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load creators")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("never leaves a stuck skeleton/spinner after a failed load settles", async () => {
    mockedService.searchCreators.mockRejectedValueOnce(new Error("network down"));
    renderPage();

    await screen.findByText("Couldn't load creators");
    expect(document.querySelector(".animate-pulse")).not.toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });

  it("a page-change request failure preserves the previously displayed creators and shows an inline error with a working retry", async () => {
    const user = userEvent.setup();
    mockedService.searchCreators.mockResolvedValueOnce(page([creator()], { page: 1, totalPages: 2, total: 11 }));
    renderPage();
    await screen.findByText("Creator One");

    mockedService.searchCreators.mockRejectedValueOnce(new Error("network down"));
    await user.click(screen.getByRole("button", { name: /next/i }));

    await waitFor(() => expect(screen.getByText(/Couldn't refresh creators/i)).toBeInTheDocument());
    // The previously loaded row is still visible — not wiped out by the failed page-2 fetch.
    expect(screen.getByText("Creator One")).toBeInTheDocument();

    mockedService.searchCreators.mockResolvedValueOnce(
      page([creator({ id: "creator-2", displayName: "Creator Two" })], { page: 2, totalPages: 2, total: 11 }),
    );
    await user.click(screen.getAllByRole("button", { name: /^retry$/i })[0]);

    await waitFor(() => expect(screen.getByText("Creator Two")).toBeInTheDocument());
    expect(screen.queryByText(/Couldn't refresh creators/i)).not.toBeInTheDocument();
  });
});
