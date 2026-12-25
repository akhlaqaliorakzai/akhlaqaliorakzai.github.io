import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Toaster } from "sonner";
import CreatorReferralsPage from "./creator-referrals-page";
import { creatorFinanceService } from "@/services/creator-finance.service";
import type { OwnReferralInfo } from "@/types/finance";

vi.mock("@/services/creator-finance.service", () => ({
  creatorFinanceService: {
    getReferralInfo: vi.fn(),
    redeemReferralCode: vi.fn(),
  },
}));

const mockedFinance = vi.mocked(creatorFinanceService);

function info(overrides: Partial<OwnReferralInfo> = {}): OwnReferralInfo {
  return {
    referralCode: "AB12CD34",
    referredBy: null,
    referralsMade: [],
    brandReferrals: [],
    ...overrides,
  };
}

function renderWithToaster() {
  return render(
    <>
      <CreatorReferralsPage />
      <Toaster />
    </>,
  );
}

beforeEach(() => {
  mockedFinance.getReferralInfo.mockReset();
  mockedFinance.redeemReferralCode.mockReset();
});

describe("CreatorReferralsPage: successful loading unchanged", () => {
  it("renders the referral code and the existing empty state for no referrals made", async () => {
    mockedFinance.getReferralInfo.mockResolvedValueOnce(info());
    render(<CreatorReferralsPage />);

    expect(await screen.findByText("AB12CD34")).toBeInTheDocument();
    expect(screen.getByText("No referrals yet")).toBeInTheDocument();
  });
});

describe("CreatorReferralsPage: brand referral credits", () => {
  it("shows a distinct empty state for brand referrals when there are none", async () => {
    mockedFinance.getReferralInfo.mockResolvedValueOnce(info());
    render(<CreatorReferralsPage />);

    expect(await screen.findByText("No brand referrals yet")).toBeInTheDocument();
  });

  it("lists brand referrals separately from creator referrals, with no commission amount shown", async () => {
    mockedFinance.getReferralInfo.mockResolvedValueOnce(
      info({
        referralsMade: [
          { id: "r1", status: "ACTIVE", createdAt: "2026-01-01T00:00:00.000Z", referred: { id: "c1", displayName: "Creator One" } },
        ],
        brandReferrals: [{ id: "b1", companyName: "Acme Co", createdAt: "2026-02-01T00:00:00.000Z" }],
      }),
    );
    render(<CreatorReferralsPage />);

    expect(await screen.findByText("Acme Co")).toBeInTheDocument();
    expect(screen.getByText("Creator One")).toBeInTheDocument();
    expect(screen.getByText("Brand")).toBeInTheDocument();
    expect(screen.queryByText("No brand referrals yet")).not.toBeInTheDocument();
    // Brand referral credits never carry a commission or reward amount.
    expect(screen.queryByText(/\$/)).not.toBeInTheDocument();
  });
});

describe("CreatorReferralsPage: reliability (loading/error/retry)", () => {
  it("shows an error state, not the empty state, when the initial load fails", async () => {
    mockedFinance.getReferralInfo.mockRejectedValueOnce(new Error("boom"));
    render(<CreatorReferralsPage />);

    expect(await screen.findByText("Couldn't load your referrals")).toBeInTheDocument();
    expect(screen.queryByText("No referrals yet")).not.toBeInTheDocument();
    expect(screen.queryByText(/boom/i)).not.toBeInTheDocument();
  });

  it("retry re-fetches and restores the normal page on success", async () => {
    const user = userEvent.setup();
    mockedFinance.getReferralInfo.mockRejectedValueOnce(new Error("boom"));
    render(<CreatorReferralsPage />);
    await screen.findByText("Couldn't load your referrals");

    mockedFinance.getReferralInfo.mockResolvedValueOnce(info({ referralCode: "ZZ99YY88" }));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("ZZ99YY88")).toBeInTheDocument());
    expect(mockedFinance.getReferralInfo).toHaveBeenCalledTimes(2);
  });

  it("a background refresh failing after a successful initial load shows a toast, not a page wipe", async () => {
    const user = userEvent.setup();
    mockedFinance.getReferralInfo.mockResolvedValueOnce(info());
    renderWithToaster();
    await screen.findByText("AB12CD34");

    mockedFinance.redeemReferralCode.mockResolvedValueOnce({ referral: {} });
    mockedFinance.getReferralInfo.mockRejectedValueOnce(new Error("refresh failed"));

    await user.type(screen.getByPlaceholderText(/AB12CD34/i), "EF56GH78");
    await user.click(screen.getByRole("button", { name: /apply code/i }));

    // The already-successfully-loaded page content must still be visible —
    // a later refresh failing must never discard it for a big error block.
    await waitFor(() => expect(screen.getByText(/couldn't refresh/i)).toBeInTheDocument());
    expect(screen.getByText("AB12CD34")).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load your referrals")).not.toBeInTheDocument();
  });
});
