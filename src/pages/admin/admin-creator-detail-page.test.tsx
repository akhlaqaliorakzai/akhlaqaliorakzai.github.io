import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AdminCreatorDetailPage from "./admin-creator-detail-page";
import { adminDirectoryService } from "@/services/admin-directory.service";
import { ApiError } from "@/services/api-client";
import { APP_ROUTES } from "@/constants/app-routes";
import type { AdminCreatorDetail } from "@/types/admin-creator";
import type { CreatorSocialAccount, SocialMetricSubmission } from "@/types/social";
import type { CampaignParticipant } from "@/types/campaign-management";

vi.mock("@/services/admin-directory.service", () => ({
  adminDirectoryService: { getCreatorDetail: vi.fn(), setCreatorActiveStatus: vi.fn() },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockedService = vi.mocked(adminDirectoryService);

const CREATOR_ID = "11111111-1111-1111-1111-111111111111";

function detailFixture(overrides: Partial<AdminCreatorDetail> = {}): AdminCreatorDetail {
  return {
    creator: {
      id: CREATOR_ID,
      displayName: "Creator One",
      countryRegion: "Canada",
      bio: "A bio.",
      referralCode: "ABC123",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      socialAccounts: [],
      user: { email: "creator-one@example.com", isActive: true, createdAt: "2026-01-01T00:00:00.000Z" },
    },
    referralInfo: { referralCode: "ABC123", referredBy: null, referralsMade: [], brandReferrals: [] },
    participations: [],
    ...overrides,
  };
}

function socialAccount(overrides: Partial<CreatorSocialAccount> = {}): CreatorSocialAccount {
  return {
    id: "acct-1",
    creatorProfileId: CREATOR_ID,
    platform: "YOUTUBE",
    profileUrl: "https://youtube.com/@creator-one",
    isRequired: true,
    status: "SELF_REPORTED",
    platformUserId: null,
    lastSyncedAt: null,
    createdAt: "2026-01-05T00:00:00.000Z",
    updatedAt: "2026-01-05T00:00:00.000Z",
    ...overrides,
  };
}

function metricSubmission(overrides: Partial<SocialMetricSubmission> = {}): SocialMetricSubmission {
  return {
    id: "metric-1",
    socialAccountId: "acct-1",
    followerCount: 1500,
    followingCount: 20,
    postCount: 42,
    evidenceUrl: null,
    source: "SELF_REPORTED",
    status: "PENDING",
    reviewedByUserId: null,
    reviewNote: null,
    reviewedAt: null,
    createdAt: "2026-01-10T00:00:00.000Z",
    ...overrides,
  };
}

function participant(overrides: Partial<CampaignParticipant> = {}): CampaignParticipant {
  return {
    id: "participant-1",
    campaignId: "campaign-1",
    creatorProfileId: CREATOR_ID,
    applicationId: null,
    status: "ACTIVE",
    addedByUserId: "admin-1",
    removedAt: null,
    removedReason: null,
    createdAt: "2026-01-15T00:00:00.000Z",
    updatedAt: "2026-01-15T00:00:00.000Z",
    campaign: { id: "campaign-1", title: "Spring Launch", slug: "spring-launch", status: "ACTIVE", requiresBrandApproval: false },
    ...overrides,
  };
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={[`/app/admin/creators/${CREATOR_ID}`]}>
      <Routes>
        <Route path="/app/admin/creators/:id" element={<AdminCreatorDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedService.getCreatorDetail.mockReset();
  mockedService.setCreatorActiveStatus.mockReset();
});

describe("AdminCreatorDetailPage: loading", () => {
  it("shows a loading spinner (not a blank page) before the request resolves", () => {
    mockedService.getCreatorDetail.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderPage();

    expect(container.querySelector(".animate-spin")).toBeInTheDocument();
    expect(screen.queryByText("Creator One")).not.toBeInTheDocument();
  });
});

describe("AdminCreatorDetailPage: successful rendering", () => {
  it("renders the creator's name, email, joined date, and Active status badge", async () => {
    mockedService.getCreatorDetail.mockResolvedValueOnce(detailFixture());
    renderPage();

    expect(await screen.findByText("Creator One")).toBeInTheDocument();
    expect(screen.getByText(/creator-one@example.com/)).toBeInTheDocument();
    expect(screen.getByText(/Joined/)).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
  });

  it("renders the Deactivated status badge for an inactive creator", async () => {
    mockedService.getCreatorDetail.mockResolvedValueOnce(
      detailFixture({ creator: { ...detailFixture().creator, user: { ...detailFixture().creator.user, isActive: false } } }),
    );
    renderPage();

    expect(await screen.findByText("Deactivated")).toBeInTheDocument();
  });
});

describe("AdminCreatorDetailPage: not-found vs. API failure", () => {
  it("shows the dead-end 'Creator not found' message (no Retry) on a genuine 404", async () => {
    mockedService.getCreatorDetail.mockRejectedValueOnce(new ApiError(404, "Creator not found."));
    renderPage();

    expect(await screen.findByText("Creator not found")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to creators/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /retry/i })).not.toBeInTheDocument();
  });

  it("shows a retry-able error state (not the misleading 'not found' message) on a non-404 failure", async () => {
    mockedService.getCreatorDetail.mockRejectedValueOnce(new ApiError(500, "Internal error"));
    renderPage();

    expect(await screen.findByText("Couldn't load this creator")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText("Creator not found")).not.toBeInTheDocument();
  });

  it("shows the retry-able error state on a plain network failure (not an ApiError at all)", async () => {
    mockedService.getCreatorDetail.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    renderPage();

    expect(await screen.findByText("Couldn't load this creator")).toBeInTheDocument();
    expect(screen.queryByText(/failed to fetch/i)).not.toBeInTheDocument();
  });

  it("retry re-calls the request and renders the creator on success", async () => {
    const user = userEvent.setup();
    mockedService.getCreatorDetail.mockRejectedValueOnce(new ApiError(500, "Internal error"));
    renderPage();
    await screen.findByText("Couldn't load this creator");

    mockedService.getCreatorDetail.mockResolvedValueOnce(detailFixture());
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Creator One")).toBeInTheDocument());
    expect(mockedService.getCreatorDetail).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedService.getCreatorDetail.mockRejectedValueOnce(new ApiError(500, "first failure"));
    renderPage();
    await screen.findByText("Couldn't load this creator");

    mockedService.getCreatorDetail.mockRejectedValueOnce(new ApiError(500, "second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedService.getCreatorDetail).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load this creator")).toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });
});

describe("AdminCreatorDetailPage: account status toggle", () => {
  it("shows a 'Deactivate' control for an active creator", async () => {
    mockedService.getCreatorDetail.mockResolvedValueOnce(detailFixture());
    renderPage();

    expect(await screen.findByRole("button", { name: /^deactivate$/i })).toBeInTheDocument();
  });

  it("shows a 'Reactivate' control for an inactive creator", async () => {
    mockedService.getCreatorDetail.mockResolvedValueOnce(
      detailFixture({ creator: { ...detailFixture().creator, user: { ...detailFixture().creator.user, isActive: false } } }),
    );
    renderPage();

    expect(await screen.findByRole("button", { name: /^reactivate$/i })).toBeInTheDocument();
  });

  it("requires confirmation before deactivating — the service is not called on the initial click", async () => {
    const user = userEvent.setup();
    mockedService.getCreatorDetail.mockResolvedValueOnce(detailFixture());
    renderPage();
    await screen.findByText("Creator One");

    await user.click(screen.getByRole("button", { name: /^deactivate$/i }));

    expect(await screen.findByText("Deactivate this account?")).toBeInTheDocument();
    expect(screen.getByText(/Creator One will be immediately signed out/i)).toBeInTheDocument();
    expect(mockedService.setCreatorActiveStatus).not.toHaveBeenCalled();
  });

  it("canceling the confirmation dialog does not call the service", async () => {
    const user = userEvent.setup();
    mockedService.getCreatorDetail.mockResolvedValueOnce(detailFixture());
    renderPage();
    await screen.findByText("Creator One");

    await user.click(screen.getByRole("button", { name: /^deactivate$/i }));
    await screen.findByText("Deactivate this account?");
    await user.click(screen.getByRole("button", { name: /^cancel$/i }));

    expect(screen.queryByText("Deactivate this account?")).not.toBeInTheDocument();
    expect(mockedService.setCreatorActiveStatus).not.toHaveBeenCalled();
  });

  it("confirming deactivation calls setCreatorActiveStatus with the creator id and isActive: false", async () => {
    const user = userEvent.setup();
    mockedService.getCreatorDetail.mockResolvedValueOnce(detailFixture());
    mockedService.setCreatorActiveStatus.mockResolvedValueOnce({
      user: { id: "user-1", email: "creator-one@example.com", role: "CREATOR", isActive: false },
    });
    renderPage();
    await screen.findByText("Creator One");

    await user.click(screen.getByRole("button", { name: /^deactivate$/i }));
    await screen.findByText("Deactivate this account?");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: /^deactivate$/i }));

    await waitFor(() => expect(mockedService.setCreatorActiveStatus).toHaveBeenCalledWith(CREATOR_ID, false));
  });

  it("confirming reactivation calls setCreatorActiveStatus with isActive: true", async () => {
    const user = userEvent.setup();
    mockedService.getCreatorDetail.mockResolvedValueOnce(
      detailFixture({ creator: { ...detailFixture().creator, user: { ...detailFixture().creator.user, isActive: false } } }),
    );
    mockedService.setCreatorActiveStatus.mockResolvedValueOnce({
      user: { id: "user-1", email: "creator-one@example.com", role: "CREATOR", isActive: true },
    });
    renderPage();
    await screen.findByText("Creator One");

    await user.click(screen.getByRole("button", { name: /^reactivate$/i }));
    await screen.findByText("Reactivate this account?");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: /^reactivate$/i }));

    await waitFor(() => expect(mockedService.setCreatorActiveStatus).toHaveBeenCalledWith(CREATOR_ID, true));
  });

  it("a successful deactivation shows a success toast and flips the badge/control to Deactivated/Reactivate without re-fetching", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.getCreatorDetail.mockResolvedValueOnce(detailFixture());
    mockedService.setCreatorActiveStatus.mockResolvedValueOnce({
      user: { id: "user-1", email: "creator-one@example.com", role: "CREATOR", isActive: false },
    });
    renderPage();
    await screen.findByText("Creator One");

    await user.click(screen.getByRole("button", { name: /^deactivate$/i }));
    await screen.findByText("Deactivate this account?");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: /^deactivate$/i }));

    await waitFor(() => expect(screen.getByText("Deactivated")).toBeInTheDocument());
    expect(await screen.findByRole("button", { name: /^reactivate$/i })).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith("Creator deactivated");
    // The page patches local state optimistically — it never calls getCreatorDetail a second time.
    expect(mockedService.getCreatorDetail).toHaveBeenCalledTimes(1);
  });

  it("a failed status change shows an error toast, closes the dialog, and leaves the status unchanged", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.getCreatorDetail.mockResolvedValueOnce(detailFixture());
    mockedService.setCreatorActiveStatus.mockRejectedValueOnce(new ApiError(400, "Cannot deactivate this account"));
    renderPage();
    await screen.findByText("Creator One");

    await user.click(screen.getByRole("button", { name: /^deactivate$/i }));
    await screen.findByText("Deactivate this account?");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: /^deactivate$/i }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't update status", { description: "Cannot deactivate this account" }),
    );
    expect(screen.queryByText("Deactivate this account?")).not.toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^deactivate$/i })).toBeInTheDocument();
  });

  it("shows a generic error description when the failure is not an ApiError", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.getCreatorDetail.mockResolvedValueOnce(detailFixture());
    mockedService.setCreatorActiveStatus.mockRejectedValueOnce(new Error("boom"));
    renderPage();
    await screen.findByText("Creator One");

    await user.click(screen.getByRole("button", { name: /^deactivate$/i }));
    await screen.findByText("Deactivate this account?");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: /^deactivate$/i }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't update status", { description: "Couldn't update this creator's status." }),
    );
  });

  it("disables both dialog buttons and shows a spinner while the mutation is in flight", async () => {
    const user = userEvent.setup();
    mockedService.getCreatorDetail.mockResolvedValueOnce(detailFixture());
    mockedService.setCreatorActiveStatus.mockReturnValueOnce(new Promise(() => {}));
    renderPage();
    await screen.findByText("Creator One");

    await user.click(screen.getByRole("button", { name: /^deactivate$/i }));
    await screen.findByText("Deactivate this account?");
    const confirmButton = within(screen.getByRole("dialog")).getByRole("button", { name: /^deactivate$/i });
    await user.click(confirmButton);

    await waitFor(() => expect(confirmButton).toBeDisabled());
    expect(screen.getByRole("button", { name: /^cancel$/i })).toBeDisabled();
    expect(confirmButton.querySelector(".animate-spin")).toBeInTheDocument();
  });
});

describe("AdminCreatorDetailPage: financial navigation actions", () => {
  it("renders both 'View payment history' and 'View wallets' actions", async () => {
    mockedService.getCreatorDetail.mockResolvedValueOnce(detailFixture());
    renderPage();

    expect(await screen.findByRole("link", { name: /view payment history/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /view wallets/i })).toBeInTheDocument();
  });

  it("the payment history link points at the Payouts page pre-filtered to this creator", async () => {
    mockedService.getCreatorDetail.mockResolvedValueOnce(detailFixture());
    renderPage();

    const link = await screen.findByRole("link", { name: /view payment history/i });
    expect(link).toHaveAttribute("href", APP_ROUTES.admin.payoutsForCreator(CREATOR_ID));
  });

  it("the wallets link points at the Payouts page's wallets tab pre-filtered to this creator", async () => {
    mockedService.getCreatorDetail.mockResolvedValueOnce(detailFixture());
    renderPage();

    const link = await screen.findByRole("link", { name: /view wallets/i });
    expect(link).toHaveAttribute("href", APP_ROUTES.admin.walletsForCreator(CREATOR_ID));
  });

  it("never renders payment totals, earnings, wallet addresses, or financial records directly on this page", async () => {
    mockedService.getCreatorDetail.mockResolvedValueOnce(detailFixture());
    renderPage();

    await screen.findByRole("link", { name: /view payment history/i });
    expect(screen.queryByText(/wallet address|0x[0-9a-f]{6}/i)).not.toBeInTheDocument();
  });
});

describe("AdminCreatorDetailPage: profile tab", () => {
  it("renders country/region, bio, and referral code", async () => {
    mockedService.getCreatorDetail.mockResolvedValueOnce(detailFixture());
    renderPage();

    await screen.findByText("Creator One");
    expect(screen.getByText("Canada")).toBeInTheDocument();
    expect(screen.getByText("A bio.")).toBeInTheDocument();
    expect(screen.getByText("ABC123")).toBeInTheDocument();
  });

  it("falls back to 'Not provided' and 'No bio provided.' when countryRegion/bio are empty", async () => {
    mockedService.getCreatorDetail.mockResolvedValueOnce(
      detailFixture({ creator: { ...detailFixture().creator, countryRegion: null, bio: "" } }),
    );
    renderPage();

    expect(await screen.findByText("Not provided")).toBeInTheDocument();
    expect(screen.getByText("No bio provided.")).toBeInTheDocument();
  });
});

describe("AdminCreatorDetailPage: social accounts tab", () => {
  it("shows the empty state when the creator has no social accounts", async () => {
    mockedService.getCreatorDetail.mockResolvedValueOnce(detailFixture({ creator: { ...detailFixture().creator, socialAccounts: [] } }));
    renderPage();

    const user = userEvent.setup();
    await screen.findByText("Creator One");
    await user.click(screen.getByRole("tab", { name: /social accounts/i }));

    expect(await screen.findByText("No social accounts submitted")).toBeInTheDocument();
  });

  it("renders a social account's platform, status, profile link, and statistics history", async () => {
    const account = socialAccount({ metricSubmissions: [metricSubmission()] });
    mockedService.getCreatorDetail.mockResolvedValueOnce(
      detailFixture({ creator: { ...detailFixture().creator, socialAccounts: [account] } }),
    );
    renderPage();

    const user = userEvent.setup();
    await screen.findByText("Creator One");
    await user.click(screen.getByRole("tab", { name: /social accounts/i }));

    expect(await screen.findByText("YouTube")).toBeInTheDocument();
    expect(screen.getByText("Self-reported stats on file")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /youtube\.com\/@creator-one/i })).toHaveAttribute(
      "href",
      "https://youtube.com/@creator-one",
    );
    expect(screen.getByText(/1,500 followers/)).toBeInTheDocument();
    expect(screen.getByText(/42 posts/)).toBeInTheDocument();
    expect(screen.getByText(/self-reported/)).toBeInTheDocument();
    expect(screen.getByText("Pending review")).toBeInTheDocument();
  });
});

describe("AdminCreatorDetailPage: referrals tab", () => {
  it("shows 'Not referred by anyone' and the empty referrals-made state when the creator has no referral activity", async () => {
    mockedService.getCreatorDetail.mockResolvedValueOnce(detailFixture());
    renderPage();

    const user = userEvent.setup();
    await screen.findByText("Creator One");
    await user.click(screen.getByRole("tab", { name: /^referrals$/i }));

    expect(await screen.findByText("Not referred by anyone.")).toBeInTheDocument();
    expect(screen.getByText("No referrals made")).toBeInTheDocument();
  });

  it("renders who referred this creator and the creators this creator has referred", async () => {
    mockedService.getCreatorDetail.mockResolvedValueOnce(
      detailFixture({
        referralInfo: {
          referralCode: "ABC123",
          referredBy: { status: "ACTIVE", createdAt: "2026-01-02T00:00:00.000Z", referrer: { id: "ref-1", displayName: "Referrer One" } },
          referralsMade: [{ id: "rm-1", status: "ACTIVE", createdAt: "2026-01-03T00:00:00.000Z", referred: { id: "ref-2", displayName: "Referred Two" } }],
          brandReferrals: [],
        },
      }),
    );
    renderPage();

    const user = userEvent.setup();
    await screen.findByText("Creator One");
    await user.click(screen.getByRole("tab", { name: /^referrals$/i }));

    expect(await screen.findByText("Referrer One")).toBeInTheDocument();
    expect(screen.getByText("Referred Two")).toBeInTheDocument();
    expect(screen.getAllByText("Active").length).toBeGreaterThan(0);
  });
});

describe("AdminCreatorDetailPage: campaign participation tab", () => {
  it("shows the empty state when the creator has no campaign participation", async () => {
    mockedService.getCreatorDetail.mockResolvedValueOnce(detailFixture());
    renderPage();

    const user = userEvent.setup();
    await screen.findByText("Creator One");
    await user.click(screen.getByRole("tab", { name: /campaign participation/i }));

    expect(await screen.findByText("No campaign participation")).toBeInTheDocument();
  });

  it("renders a participation row with the campaign title, campaign status, and participant status", async () => {
    mockedService.getCreatorDetail.mockResolvedValueOnce(detailFixture({ participations: [participant()] }));
    renderPage();

    const user = userEvent.setup();
    await screen.findByText("Creator One");
    await user.click(screen.getByRole("tab", { name: /campaign participation/i }));

    expect(await screen.findByText("Spring Launch")).toBeInTheDocument();
    expect(screen.getByText("Participating")).toBeInTheDocument();
    expect(screen.getAllByText("Active").length).toBeGreaterThan(0);
  });
});
