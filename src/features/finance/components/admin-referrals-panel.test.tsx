import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AdminReferralsPanel } from "./admin-referrals-panel";
import { adminFinanceService } from "@/services/admin-finance.service";
import type { AdminReferral } from "@/types/finance";
import type { PaginatedResult } from "@/types/campaign-management";

vi.mock("@/services/admin-finance.service", () => ({
  adminFinanceService: { listReferrals: vi.fn(), revokeReferral: vi.fn() },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockedService = vi.mocked(adminFinanceService);

function referral(overrides: Partial<AdminReferral> = {}): AdminReferral {
  return {
    id: "ref1",
    status: "ACTIVE",
    revokedReason: null,
    revokedAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    referrer: { id: "creator-1", displayName: "Creator One" },
    referred: { id: "creator-2", displayName: "Creator Two" },
    ...overrides,
  };
}

function page(items: AdminReferral[], overrides: Partial<PaginatedResult<AdminReferral>> = {}): PaginatedResult<AdminReferral> {
  return { items, page: 1, pageSize: 20, total: items.length, totalPages: 1, ...overrides };
}

beforeEach(() => {
  mockedService.listReferrals.mockReset();
  mockedService.revokeReferral.mockReset();
});

describe("AdminReferralsPanel: rendering", () => {
  it("renders the referrer, referred creator, date, and status badge", async () => {
    mockedService.listReferrals.mockResolvedValueOnce(page([referral()]));
    render(<AdminReferralsPanel />);

    expect(await screen.findByText(/Creator One/)).toBeInTheDocument();
    expect(screen.getByText(/Creator Two/)).toBeInTheDocument();
    expect(screen.getByText("referred")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(mockedService.listReferrals).toHaveBeenCalledWith({ page: 1, pageSize: 20 });
  });

  it("shows a loading skeleton before the first response resolves", () => {
    mockedService.listReferrals.mockReturnValueOnce(new Promise(() => {}));
    const { container } = render(<AdminReferralsPanel />);

    expect(screen.queryByText(/Creator One/)).not.toBeInTheDocument();
    expect(screen.queryByText("No referrals yet")).not.toBeInTheDocument();
    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
  });

  it("shows the empty state when there are no referrals", async () => {
    mockedService.listReferrals.mockResolvedValueOnce(page([]));
    render(<AdminReferralsPanel />);

    expect(await screen.findByText("No referrals yet")).toBeInTheDocument();
  });

  it("shows the revoked reason instead of action controls for a REVOKED referral", async () => {
    mockedService.listReferrals.mockResolvedValueOnce(
      page([referral({ status: "REVOKED", revokedReason: "Self-referral detected" })]),
    );
    render(<AdminReferralsPanel />);

    await screen.findByText(/Creator One/);
    expect(screen.getByText("Revoked")).toBeInTheDocument();
    expect(screen.getByText(/Revoked: "Self-referral detected"/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /revoke/i })).not.toBeInTheDocument();
  });

  it("shows no revoked-reason text for a REVOKED referral that has none", async () => {
    mockedService.listReferrals.mockResolvedValueOnce(page([referral({ status: "REVOKED", revokedReason: null })]));
    render(<AdminReferralsPanel />);

    await screen.findByText(/Creator One/);
    expect(screen.queryByText(/Revoked:/)).not.toBeInTheDocument();
  });
});

describe("AdminReferralsPanel: pagination", () => {
  it("renders pagination and requests the next page", async () => {
    const user = userEvent.setup();
    mockedService.listReferrals.mockResolvedValueOnce(page([referral()], { totalPages: 3 }));
    render(<AdminReferralsPanel />);
    await screen.findByText(/Creator One/);

    mockedService.listReferrals.mockResolvedValueOnce(page([referral({ id: "ref2" })], { page: 2, totalPages: 3 }));
    await user.click(screen.getByRole("button", { name: /next/i }));

    await waitFor(() => expect(mockedService.listReferrals).toHaveBeenLastCalledWith({ page: 2, pageSize: 20 }));
  });

  it("the component never sends a status filter — no filter control exists in the UI, and refresh() always omits it", async () => {
    mockedService.listReferrals.mockResolvedValueOnce(page([referral()]));
    render(<AdminReferralsPanel />);

    await screen.findByText(/Creator One/);
    expect(mockedService.listReferrals).toHaveBeenCalledWith({ page: 1, pageSize: 20 });
    expect(mockedService.listReferrals.mock.calls[0][0]).not.toHaveProperty("status");
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });
});

describe("AdminReferralsPanel: revocation requires confirmation", () => {
  it("the Revoke button is visible only for an ACTIVE referral", async () => {
    mockedService.listReferrals.mockResolvedValueOnce(page([referral({ status: "ACTIVE" })]));
    render(<AdminReferralsPanel />);

    await screen.findByText(/Creator One/);
    expect(screen.getByRole("button", { name: /revoke/i })).toBeInTheDocument();
  });

  it("clicking Revoke opens a confirmation dialog without calling revokeReferral", async () => {
    const user = userEvent.setup();
    mockedService.listReferrals.mockResolvedValueOnce(page([referral()]));
    render(<AdminReferralsPanel />);
    await screen.findByText(/Creator One/);

    await user.click(screen.getByRole("button", { name: /revoke/i }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Revoke this referral?");
    expect(dialog).toHaveTextContent("Creator One will no longer be credited as Creator Two's referrer");
    expect(mockedService.revokeReferral).not.toHaveBeenCalled();
  });

  it("canceling the dialog never invokes revokeReferral", async () => {
    const user = userEvent.setup();
    mockedService.listReferrals.mockResolvedValueOnce(page([referral()]));
    render(<AdminReferralsPanel />);
    await screen.findByText(/Creator One/);

    await user.click(screen.getByRole("button", { name: /revoke/i }));
    await screen.findByRole("dialog");
    await user.click(screen.getByRole("button", { name: /cancel/i }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(mockedService.revokeReferral).not.toHaveBeenCalled();
  });

  it("confirming revocation calls revokeReferral with the referral id and the typed (optional) reason", async () => {
    const user = userEvent.setup();
    mockedService.listReferrals.mockResolvedValueOnce(page([referral()]));
    mockedService.revokeReferral.mockResolvedValueOnce({ referral: referral({ status: "REVOKED" }) });
    render(<AdminReferralsPanel />);
    await screen.findByText(/Creator One/);

    await user.type(screen.getByPlaceholderText(/optional reason/i), "Mutual loop detected");
    await user.click(screen.getByRole("button", { name: /revoke/i }));
    const dialog = await screen.findByRole("dialog");
    mockedService.listReferrals.mockResolvedValueOnce(page([referral({ status: "REVOKED" })]));
    await user.click(within(dialog).getByRole("button", { name: /^revoke$/i }));

    await waitFor(() => expect(mockedService.revokeReferral).toHaveBeenCalledWith("ref1", "Mutual loop detected"));
  });

  it("confirming revocation with no reason typed sends undefined, not an empty string", async () => {
    const user = userEvent.setup();
    mockedService.listReferrals.mockResolvedValueOnce(page([referral()]));
    mockedService.revokeReferral.mockResolvedValueOnce({ referral: referral({ status: "REVOKED" }) });
    render(<AdminReferralsPanel />);
    await screen.findByText(/Creator One/);

    await user.click(screen.getByRole("button", { name: /revoke/i }));
    const dialog = await screen.findByRole("dialog");
    mockedService.listReferrals.mockResolvedValueOnce(page([referral({ status: "REVOKED" })]));
    await user.click(within(dialog).getByRole("button", { name: /^revoke$/i }));

    await waitFor(() => expect(mockedService.revokeReferral).toHaveBeenCalledWith("ref1", undefined));
  });
});

describe("AdminReferralsPanel: successful revocation", () => {
  it("refreshes the list, closes the dialog, and shows a success toast", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.listReferrals.mockResolvedValueOnce(page([referral()]));
    mockedService.revokeReferral.mockResolvedValueOnce({ referral: referral({ status: "REVOKED" }) });
    render(<AdminReferralsPanel />);
    await screen.findByText(/Creator One/);

    await user.click(screen.getByRole("button", { name: /revoke/i }));
    const dialog = await screen.findByRole("dialog");
    mockedService.listReferrals.mockResolvedValueOnce(page([referral({ status: "REVOKED", revokedReason: null })]));
    await user.click(within(dialog).getByRole("button", { name: /^revoke$/i }));

    await waitFor(() => expect(mockedService.listReferrals).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Referral revoked"));
    expect(await screen.findByText("Revoked")).toBeInTheDocument();
  });
});

describe("AdminReferralsPanel: revocation failure handling", () => {
  it("shows an error toast, keeps the dialog open, and never silently revokes the referral", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.listReferrals.mockResolvedValueOnce(page([referral()]));
    mockedService.revokeReferral.mockRejectedValueOnce(new Error("network down"));
    render(<AdminReferralsPanel />);
    await screen.findByText(/Creator One/);

    await user.click(screen.getByRole("button", { name: /revoke/i }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /^revoke$/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't revoke referral", expect.anything()));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getAllByText(/Creator One/).length).toBeGreaterThan(0);
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(mockedService.listReferrals).toHaveBeenCalledTimes(1);
  });

  it("re-enables the confirm/cancel buttons after a failed revocation", async () => {
    const user = userEvent.setup();
    mockedService.listReferrals.mockResolvedValueOnce(page([referral()]));
    mockedService.revokeReferral.mockRejectedValueOnce(new Error("network down"));
    render(<AdminReferralsPanel />);
    await screen.findByText(/Creator One/);

    await user.click(screen.getByRole("button", { name: /revoke/i }));
    const dialog = await screen.findByRole("dialog");
    const confirmButton = within(dialog).getByRole("button", { name: /^revoke$/i });
    await user.click(confirmButton);

    await waitFor(() => expect(confirmButton).not.toBeDisabled());
    expect(within(dialog).getByRole("button", { name: /cancel/i })).not.toBeDisabled();
  });
});

describe("AdminReferralsPanel: initial load failure — persistent, retryable error", () => {
  it("shows a retry-able error state, not a permanent skeleton, when the initial load fails", async () => {
    mockedService.listReferrals.mockRejectedValueOnce(new Error("network down"));
    render(<AdminReferralsPanel />);

    expect(await screen.findByText("Couldn't load referrals")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("never leaves a stuck skeleton once the failed initial load settles", async () => {
    mockedService.listReferrals.mockRejectedValueOnce(new Error("network down"));
    const { container } = render(<AdminReferralsPanel />);

    await screen.findByText("Couldn't load referrals");
    expect(container.querySelector(".animate-pulse")).not.toBeInTheDocument();
  });

  it("retry re-calls the request and renders the referrals on success", async () => {
    const user = userEvent.setup();
    mockedService.listReferrals.mockRejectedValueOnce(new Error("down"));
    render(<AdminReferralsPanel />);
    await screen.findByText("Couldn't load referrals");

    mockedService.listReferrals.mockResolvedValueOnce(page([referral()]));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText(/Creator One/)).toBeInTheDocument());
    expect(mockedService.listReferrals).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedService.listReferrals.mockRejectedValueOnce(new Error("first failure"));
    render(<AdminReferralsPanel />);
    await screen.findByText("Couldn't load referrals");

    mockedService.listReferrals.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedService.listReferrals).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load referrals")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("disables the retry button while a retry is pending, so a duplicate click never issues a second concurrent request", async () => {
    const user = userEvent.setup();
    mockedService.listReferrals.mockRejectedValueOnce(new Error("down"));
    render(<AdminReferralsPanel />);
    await screen.findByText("Couldn't load referrals");

    mockedService.listReferrals.mockReturnValueOnce(new Promise(() => {}));
    const retryButton = screen.getByRole("button", { name: /retry/i });
    await user.click(retryButton);
    await waitFor(() => expect(retryButton).toBeDisabled());

    await user.click(retryButton);

    expect(mockedService.listReferrals).toHaveBeenCalledTimes(2);
  });
});

describe("AdminReferralsPanel: refresh failure preserves prior results", () => {
  it("keeps showing the last loaded referrals (with an inline retry banner) when a page-change refetch fails", async () => {
    const user = userEvent.setup();
    mockedService.listReferrals.mockResolvedValueOnce(page([referral()], { totalPages: 3 }));
    render(<AdminReferralsPanel />);
    await screen.findByText(/Creator One/);

    mockedService.listReferrals.mockRejectedValueOnce(new Error("network blip"));
    await user.click(screen.getByRole("button", { name: /next/i }));

    expect(await screen.findByText(/couldn't refresh referrals/i)).toBeInTheDocument();
    expect(screen.getByText(/Creator One/)).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load referrals")).not.toBeInTheDocument();
  });

  it("keeps showing the last loaded referrals when the refresh after a successful revocation fails, without an unhandled rejection", async () => {
    const user = userEvent.setup();
    mockedService.listReferrals.mockResolvedValueOnce(page([referral()]));
    mockedService.revokeReferral.mockResolvedValueOnce({ referral: referral({ status: "REVOKED" }) });
    render(<AdminReferralsPanel />);
    await screen.findByText(/Creator One/);

    await user.click(screen.getByRole("button", { name: /revoke/i }));
    const dialog = await screen.findByRole("dialog");
    // The revocation itself succeeds, but the resulting refresh() call fails.
    mockedService.listReferrals.mockRejectedValueOnce(new Error("network blip"));
    await user.click(within(dialog).getByRole("button", { name: /^revoke$/i }));

    await waitFor(() => expect(mockedService.listReferrals).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(/couldn't refresh referrals/i)).toBeInTheDocument();
    // The revocation itself already succeeded — the previously-loaded
    // referral is still visible, not replaced by a full-panel error.
    expect(screen.getByText(/Creator One/)).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load referrals")).not.toBeInTheDocument();
  });

  it("retrying from the inline banner re-calls the request and clears the banner on success", async () => {
    const user = userEvent.setup();
    mockedService.listReferrals.mockResolvedValueOnce(page([referral()], { totalPages: 3 }));
    render(<AdminReferralsPanel />);
    await screen.findByText(/Creator One/);

    mockedService.listReferrals.mockRejectedValueOnce(new Error("network blip"));
    await user.click(screen.getByRole("button", { name: /next/i }));
    await screen.findByText(/couldn't refresh referrals/i);

    mockedService.listReferrals.mockResolvedValueOnce(page([referral({ id: "ref2" })], { page: 2, totalPages: 3 }));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.queryByText(/couldn't refresh referrals/i)).not.toBeInTheDocument());
    expect(mockedService.listReferrals).toHaveBeenCalledTimes(3);
  });
});

describe("AdminReferralsPanel: stale-response protection", () => {
  it("discards a slow page response that resolves after a newer page's response, instead of overwriting it", async () => {
    // Pagination is driven by `result.page` (the last successfully loaded
    // page), not the component's local `page` state — so while a page
    // change is still in flight, both Next and Previous remain enabled and
    // compute their target from the stale displayed page. This makes a
    // genuine overlapping-request race reachable: Next (→3, left pending),
    // then Previous (→1, computed from the still-displayed page 2).
    const user = userEvent.setup();
    mockedService.listReferrals.mockResolvedValueOnce(page([referral()], { page: 1, totalPages: 3 }));
    render(<AdminReferralsPanel />);
    await screen.findByText(/Creator One/);

    mockedService.listReferrals.mockResolvedValueOnce(
      page([referral({ referrer: { id: "creator-p2", displayName: "Page Two Creator" } })], { page: 2, totalPages: 3 }),
    );
    await user.click(screen.getByRole("button", { name: /next/i }));
    await screen.findByText(/Page Two Creator/);

    let resolvePage3!: (value: PaginatedResult<AdminReferral>) => void;
    mockedService.listReferrals.mockReturnValueOnce(
      new Promise((resolve) => {
        resolvePage3 = resolve;
      }),
    );
    await user.click(screen.getByRole("button", { name: /next/i }));

    mockedService.listReferrals.mockResolvedValueOnce(
      page([referral({ referrer: { id: "creator-p1", displayName: "Page One Creator" } })], { page: 1, totalPages: 3 }),
    );
    await user.click(screen.getByRole("button", { name: /previous/i }));

    await waitFor(() => expect(screen.getByText(/Page One Creator/)).toBeInTheDocument());

    // The slower page-3 request now resolves — it must be discarded, not
    // overwrite the already-rendered page-1 data.
    resolvePage3(
      page([referral({ referrer: { id: "creator-stale", displayName: "Stale Page Three Creator" } })], {
        page: 3,
        totalPages: 3,
      }),
    );

    await waitFor(() => expect(mockedService.listReferrals).toHaveBeenCalledTimes(4));
    expect(screen.queryByText(/Stale Page Three Creator/)).not.toBeInTheDocument();
    expect(screen.getByText(/Page One Creator/)).toBeInTheDocument();
  });
});
