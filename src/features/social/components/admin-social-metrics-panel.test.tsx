import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AdminSocialMetricsPanel } from "./admin-social-metrics-panel";
import { adminSocialMetricsService } from "@/services/admin-social-metrics.service";
import type { AdminSocialMetricSubmission } from "@/types/social";
import type { PaginatedResult } from "@/types/campaign-management";

vi.mock("@/services/admin-social-metrics.service", () => ({
  adminSocialMetricsService: { list: vi.fn(), review: vi.fn() },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockedService = vi.mocked(adminSocialMetricsService);

function submission(overrides: Partial<AdminSocialMetricSubmission> = {}): AdminSocialMetricSubmission {
  return {
    id: "s1",
    socialAccountId: "sa1",
    followerCount: 1000,
    followingCount: null,
    postCount: null,
    evidenceUrl: null,
    source: "SELF_REPORTED",
    status: "PENDING",
    reviewedByUserId: null,
    reviewNote: null,
    reviewedAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    socialAccount: {
      platform: "INSTAGRAM",
      profileUrl: "https://instagram.com/creator1",
      creatorProfile: { id: "c1", displayName: "Creator One" },
    },
    ...overrides,
  };
}

function page(items: AdminSocialMetricSubmission[], overrides: Partial<PaginatedResult<AdminSocialMetricSubmission>> = {}): PaginatedResult<AdminSocialMetricSubmission> {
  return { items, page: 1, pageSize: 20, total: items.length, totalPages: 1, ...overrides };
}

beforeEach(() => {
  mockedService.list.mockReset();
  mockedService.review.mockReset();
});

describe("AdminSocialMetricsPanel: status filter", () => {
  it("defaults to the PENDING filter on first load", async () => {
    mockedService.list.mockResolvedValueOnce(page([submission()]));
    render(<AdminSocialMetricsPanel />);

    await screen.findByText("Creator One · Instagram");
    expect(mockedService.list).toHaveBeenCalledWith({ status: "PENDING", page: 1, pageSize: 20 });
  });

  it("re-fetches with the chosen status and resets to page 1 when the filter changes", async () => {
    const user = userEvent.setup();
    mockedService.list.mockResolvedValueOnce(page([submission()]));
    render(<AdminSocialMetricsPanel />);
    await screen.findByText("Creator One · Instagram");

    mockedService.list.mockResolvedValueOnce(
      page([submission({ id: "s2", status: "APPROVED" })], { page: 1 }),
    );
    await user.click(screen.getByRole("combobox", { name: "Filter by status" }));
    await user.click(await screen.findByRole("option", { name: "Approved" }));

    await waitFor(() =>
      expect(mockedService.list).toHaveBeenLastCalledWith({
        status: "APPROVED",
        platform: undefined,
        page: 1,
        pageSize: 20,
      }),
    );
  });

  it("shows a filter-specific empty state when a non-All filter has no results", async () => {
    mockedService.list.mockResolvedValueOnce(page([]));
    render(<AdminSocialMetricsPanel />);

    expect(await screen.findByText("No pending submissions")).toBeInTheDocument();
  });
});

describe("AdminSocialMetricsPanel: platform filter", () => {
  it("defaults to no platform restriction ('All platforms') on first load", async () => {
    mockedService.list.mockResolvedValueOnce(page([submission()]));
    render(<AdminSocialMetricsPanel />);

    await screen.findByText("Creator One · Instagram");
    expect(mockedService.list).toHaveBeenCalledWith({
      status: "PENDING",
      platform: undefined,
      page: 1,
      pageSize: 20,
    });
    expect(screen.getByRole("combobox", { name: "Filter by platform" })).toHaveTextContent("All platforms");
  });

  it("renders every platform as a selectable option, labeled the same way the rest of the app labels platforms", async () => {
    const user = userEvent.setup();
    mockedService.list.mockResolvedValueOnce(page([submission()]));
    render(<AdminSocialMetricsPanel />);
    await screen.findByText("Creator One · Instagram");

    await user.click(screen.getByRole("combobox", { name: "Filter by platform" }));

    for (const label of ["All platforms", "X", "CoinMarketCap", "Binance Square", "Instagram", "YouTube"]) {
      expect(await screen.findByRole("option", { name: label })).toBeInTheDocument();
    }
  });

  it("re-fetches with the chosen platform and resets to page 1 when the filter changes", async () => {
    const user = userEvent.setup();
    mockedService.list.mockResolvedValueOnce(page([submission()]));
    render(<AdminSocialMetricsPanel />);
    await screen.findByText("Creator One · Instagram");

    mockedService.list.mockResolvedValueOnce(
      page([submission({ id: "s2", socialAccount: { ...submission().socialAccount, platform: "YOUTUBE" } })]),
    );
    await user.click(screen.getByRole("combobox", { name: "Filter by platform" }));
    await user.click(await screen.findByRole("option", { name: "YouTube" }));

    await waitFor(() =>
      expect(mockedService.list).toHaveBeenLastCalledWith({
        status: "PENDING",
        platform: "YOUTUBE",
        page: 1,
        pageSize: 20,
      }),
    );
  });

  it("selecting 'All platforms' after a specific platform removes the platform restriction", async () => {
    const user = userEvent.setup();
    mockedService.list.mockResolvedValueOnce(page([submission()]));
    render(<AdminSocialMetricsPanel />);
    await screen.findByText("Creator One · Instagram");

    mockedService.list.mockResolvedValueOnce(page([submission()]));
    await user.click(screen.getByRole("combobox", { name: "Filter by platform" }));
    await user.click(await screen.findByRole("option", { name: "Instagram" }));
    await waitFor(() =>
      expect(mockedService.list).toHaveBeenLastCalledWith({
        status: "PENDING",
        platform: "INSTAGRAM",
        page: 1,
        pageSize: 20,
      }),
    );

    mockedService.list.mockResolvedValueOnce(page([submission()]));
    await user.click(screen.getByRole("combobox", { name: "Filter by platform" }));
    await user.click(await screen.findByRole("option", { name: "All platforms" }));

    await waitFor(() =>
      expect(mockedService.list).toHaveBeenLastCalledWith({
        status: "PENDING",
        platform: undefined,
        page: 1,
        pageSize: 20,
      }),
    );
  });

  it("status and platform filters are sent together and both take effect independently", async () => {
    const user = userEvent.setup();
    mockedService.list.mockResolvedValueOnce(page([submission()]));
    render(<AdminSocialMetricsPanel />);
    await screen.findByText("Creator One · Instagram");

    mockedService.list.mockResolvedValueOnce(page([submission()]));
    await user.click(screen.getByRole("combobox", { name: "Filter by platform" }));
    await user.click(await screen.findByRole("option", { name: "Instagram" }));
    await waitFor(() =>
      expect(mockedService.list).toHaveBeenLastCalledWith({
        status: "PENDING",
        platform: "INSTAGRAM",
        page: 1,
        pageSize: 20,
      }),
    );

    mockedService.list.mockResolvedValueOnce(page([submission({ status: "APPROVED" })]));
    await user.click(screen.getByRole("combobox", { name: "Filter by status" }));
    await user.click(await screen.findByRole("option", { name: "Approved" }));

    // The platform filter chosen first is preserved once the status filter also changes.
    await waitFor(() =>
      expect(mockedService.list).toHaveBeenLastCalledWith({
        status: "APPROVED",
        platform: "INSTAGRAM",
        page: 1,
        pageSize: 20,
      }),
    );
  });

  it("changing the platform filter while on a later page resets pagination to page 1", async () => {
    const user = userEvent.setup();
    mockedService.list.mockResolvedValueOnce(page([submission()], { page: 1, totalPages: 3 }));
    render(<AdminSocialMetricsPanel />);
    await screen.findByText("Creator One · Instagram");

    // Move to page 2 first (real pagination, via the Pagination component's own "Next" control).
    mockedService.list.mockResolvedValueOnce(page([submission()], { page: 2, totalPages: 3 }));
    await user.click(screen.getByRole("button", { name: /next/i }));
    await waitFor(() =>
      expect(mockedService.list).toHaveBeenLastCalledWith({
        status: "PENDING",
        platform: undefined,
        page: 2,
        pageSize: 20,
      }),
    );

    mockedService.list.mockResolvedValueOnce(page([submission()]));
    await user.click(screen.getByRole("combobox", { name: "Filter by platform" }));
    await user.click(await screen.findByRole("option", { name: "X" }));

    await waitFor(() =>
      expect(mockedService.list).toHaveBeenLastCalledWith({
        status: "PENDING",
        platform: "X",
        page: 1,
        pageSize: 20,
      }),
    );
  });

  it("changing the status filter while on a later page resets pagination to page 1", async () => {
    const user = userEvent.setup();
    mockedService.list.mockResolvedValueOnce(page([submission()], { page: 1, totalPages: 3 }));
    render(<AdminSocialMetricsPanel />);
    await screen.findByText("Creator One · Instagram");

    mockedService.list.mockResolvedValueOnce(page([submission()], { page: 2, totalPages: 3 }));
    await user.click(screen.getByRole("button", { name: /next/i }));
    await waitFor(() =>
      expect(mockedService.list).toHaveBeenLastCalledWith({
        status: "PENDING",
        platform: undefined,
        page: 2,
        pageSize: 20,
      }),
    );

    mockedService.list.mockResolvedValueOnce(page([submission({ status: "APPROVED" })]));
    await user.click(screen.getByRole("combobox", { name: "Filter by status" }));
    await user.click(await screen.findByRole("option", { name: "Approved" }));

    await waitFor(() =>
      expect(mockedService.list).toHaveBeenLastCalledWith({
        status: "APPROVED",
        platform: undefined,
        page: 1,
        pageSize: 20,
      }),
    );
  });
});

describe("AdminSocialMetricsPanel: loading", () => {
  it("shows a loading skeleton (not a blank page) before the request resolves", () => {
    mockedService.list.mockReturnValueOnce(new Promise(() => {}));
    const { container } = render(<AdminSocialMetricsPanel />);

    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
    expect(screen.queryByText("Creator One · Instagram")).not.toBeInTheDocument();
  });
});

describe("AdminSocialMetricsPanel: review actions (unchanged)", () => {
  it("approves a submission and refreshes the list", async () => {
    const user = userEvent.setup();
    mockedService.list.mockResolvedValueOnce(page([submission()]));
    mockedService.review.mockResolvedValueOnce({ submission: submission({ status: "APPROVED" }) });
    mockedService.list.mockResolvedValueOnce(page([submission({ status: "APPROVED" })]));
    render(<AdminSocialMetricsPanel />);
    await screen.findByText("Creator One · Instagram");

    await user.click(screen.getByRole("button", { name: /approve/i }));

    await waitFor(() => expect(mockedService.review).toHaveBeenCalledWith("s1", "APPROVED", undefined));
    await waitFor(() => expect(mockedService.list).toHaveBeenCalledTimes(2));
  });
});

describe("AdminSocialMetricsPanel: reliability (initial load error/retry)", () => {
  it("shows a retry-able error state, not a permanent skeleton, when the initial load fails", async () => {
    mockedService.list.mockRejectedValueOnce(new Error("network down"));
    render(<AdminSocialMetricsPanel />);

    expect(await screen.findByText("Couldn't load submissions")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("never leaves a stuck skeleton once the failed initial load settles", async () => {
    mockedService.list.mockRejectedValueOnce(new Error("network down"));
    const { container } = render(<AdminSocialMetricsPanel />);

    await screen.findByText("Couldn't load submissions");
    expect(container.querySelector(".animate-pulse")).not.toBeInTheDocument();
  });

  it("retry re-calls the request and renders results on success", async () => {
    const user = userEvent.setup();
    mockedService.list.mockRejectedValueOnce(new Error("down"));
    render(<AdminSocialMetricsPanel />);
    await screen.findByText("Couldn't load submissions");

    mockedService.list.mockResolvedValueOnce(page([submission({ socialAccount: { ...submission().socialAccount, creatorProfile: { id: "c2", displayName: "Recovered Creator" } } })]));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Recovered Creator · Instagram")).toBeInTheDocument());
    expect(mockedService.list).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedService.list.mockRejectedValueOnce(new Error("first failure"));
    render(<AdminSocialMetricsPanel />);
    await screen.findByText("Couldn't load submissions");

    mockedService.list.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedService.list).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load submissions")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("disables the retry button while a retry is pending, so a duplicate click never issues a second concurrent request", async () => {
    const user = userEvent.setup();
    mockedService.list.mockRejectedValueOnce(new Error("down"));
    render(<AdminSocialMetricsPanel />);
    await screen.findByText("Couldn't load submissions");

    mockedService.list.mockReturnValueOnce(new Promise(() => {}));
    const retryButton = screen.getByRole("button", { name: /retry/i });
    await user.click(retryButton);
    await waitFor(() => expect(retryButton).toBeDisabled());

    await user.click(retryButton);

    expect(mockedService.list).toHaveBeenCalledTimes(2);
  });
});

describe("AdminSocialMetricsPanel: refresh failure preserves prior results", () => {
  it("keeps showing the last loaded submissions (with an inline retry banner) when a filter-triggered refetch fails", async () => {
    const user = userEvent.setup();
    mockedService.list.mockResolvedValueOnce(page([submission()]));
    render(<AdminSocialMetricsPanel />);
    await screen.findByText("Creator One · Instagram");

    mockedService.list.mockRejectedValueOnce(new Error("network blip"));
    await user.click(screen.getByRole("combobox", { name: "Filter by status" }));
    await user.click(await screen.findByRole("option", { name: "Approved" }));

    expect(await screen.findByText(/couldn't refresh submissions/i)).toBeInTheDocument();
    expect(screen.getByText("Creator One · Instagram")).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load submissions")).not.toBeInTheDocument();
  });

  it("keeps showing the last loaded submissions when the refresh after a successful review fails", async () => {
    const user = userEvent.setup();
    mockedService.list.mockResolvedValueOnce(page([submission()]));
    mockedService.review.mockResolvedValueOnce({ submission: submission({ status: "APPROVED" }) });
    mockedService.list.mockRejectedValueOnce(new Error("network blip"));
    render(<AdminSocialMetricsPanel />);
    await screen.findByText("Creator One · Instagram");

    await user.click(screen.getByRole("button", { name: /approve/i }));

    await waitFor(() => expect(mockedService.list).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(/couldn't refresh submissions/i)).toBeInTheDocument();
    // The review action itself already succeeded — the previously-loaded
    // submission is still visible, not replaced by a full-panel error.
    expect(screen.getByText("Creator One · Instagram")).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load submissions")).not.toBeInTheDocument();
  });
});
