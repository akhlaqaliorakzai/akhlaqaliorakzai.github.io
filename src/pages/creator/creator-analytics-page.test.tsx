import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CreatorAnalyticsPage from "./creator-analytics-page";
import { creatorProfileService } from "@/services/creator-profile.service";
import type { LatestMetricsEntry, SocialMetricSubmission } from "@/types/social";

vi.mock("@/services/creator-profile.service", () => ({
  creatorProfileService: {
    getLatestMetrics: vi.fn(),
    listMetricSubmissions: vi.fn(),
  },
}));

const mockedProfile = vi.mocked(creatorProfileService);

function submission(overrides: Partial<SocialMetricSubmission> = {}): SocialMetricSubmission {
  return {
    id: "sub-1",
    socialAccountId: "acct-1",
    followerCount: 1000,
    followingCount: 100,
    postCount: 50,
    evidenceUrl: null,
    source: "SELF_REPORTED",
    status: "APPROVED",
    reviewedByUserId: "admin-1",
    reviewNote: null,
    reviewedAt: "2026-01-01T00:00:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

beforeEach(() => {
  mockedProfile.getLatestMetrics.mockReset();
  mockedProfile.listMetricSubmissions.mockReset().mockResolvedValue([]);
});

describe("CreatorAnalyticsPage: genuine empty state", () => {
  it("shows the no-reviewed-statistics empty state when nothing has an approved submission yet, distinct from the error state", async () => {
    mockedProfile.getLatestMetrics.mockResolvedValueOnce([
      { platform: "X", profileUrl: "https://x.com/me", status: "PROFILE_SUBMITTED", latestApproved: null },
    ]);
    render(<CreatorAnalyticsPage />);

    expect(await screen.findByText("No reviewed statistics yet")).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load your analytics")).not.toBeInTheDocument();
  });
});

describe("CreatorAnalyticsPage: source labeling", () => {
  it("labels an API_VERIFIED submission as API-verified, never Self-reported", async () => {
    const entry: LatestMetricsEntry = {
      platform: "YOUTUBE",
      profileUrl: "https://youtube.com/@creator",
      status: "METRICS_API_VERIFIED",
      latestApproved: submission({ source: "API_VERIFIED" }),
    };
    mockedProfile.getLatestMetrics.mockResolvedValue([entry]);

    render(<CreatorAnalyticsPage />);

    // The caption (not the status badge, which also legitimately says
    // "API-verified") must reflect the submission's real source.
    expect(await screen.findByText(/API-verified\s*·\s*last updated/)).toBeInTheDocument();
    expect(screen.queryByText(/^Self-reported\s*·/)).not.toBeInTheDocument();
  });

  it("labels a SELF_REPORTED submission as Self-reported", async () => {
    const entry: LatestMetricsEntry = {
      platform: "X",
      profileUrl: "https://x.com/creator",
      status: "SELF_REPORTED",
      latestApproved: submission({ source: "SELF_REPORTED" }),
    };
    mockedProfile.getLatestMetrics.mockResolvedValue([entry]);

    render(<CreatorAnalyticsPage />);

    // The caption (not the status badge, which separately and legitimately
    // says "Self-reported stats on file") must reflect the real source.
    expect(await screen.findByText(/Self-reported\s*·\s*last updated/)).toBeInTheDocument();
    expect(screen.queryByText(/API-verified\s*·/)).not.toBeInTheDocument();
  });

  it("never renders an internal documentation file path in the page subtext", async () => {
    mockedProfile.getLatestMetrics.mockResolvedValue([]);

    render(<CreatorAnalyticsPage />);

    await screen.findByText("No reviewed statistics yet");
    expect(screen.queryByText(/docs\//)).not.toBeInTheDocument();
  });
});

describe("CreatorAnalyticsPage: reliability (loading/error/retry)", () => {
  it("shows an error state with Retry when the initial load fails — distinct from the genuine empty state", async () => {
    mockedProfile.getLatestMetrics.mockRejectedValueOnce(new Error("boom"));
    render(<CreatorAnalyticsPage />);

    expect(await screen.findByText("Couldn't load your analytics")).toBeInTheDocument();
    // Must not be confused with the real "no data" empty state.
    expect(screen.queryByText("No reviewed statistics yet")).not.toBeInTheDocument();
    expect(screen.queryByText(/boom/i)).not.toBeInTheDocument();
  });

  it("retry re-fetches and restores the normal page on success", async () => {
    const user = userEvent.setup();
    mockedProfile.getLatestMetrics.mockRejectedValueOnce(new Error("boom"));
    render(<CreatorAnalyticsPage />);
    await screen.findByText("Couldn't load your analytics");

    mockedProfile.getLatestMetrics.mockResolvedValueOnce([]);
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("No reviewed statistics yet")).toBeInTheDocument());
    expect(mockedProfile.getLatestMetrics).toHaveBeenCalledTimes(2);
  });

  it("a failing per-platform history fetch after a successful metrics fetch still surfaces the error state, not a silent half-render", async () => {
    const entry: LatestMetricsEntry = {
      platform: "X",
      profileUrl: "https://x.com/creator",
      status: "SELF_REPORTED",
      latestApproved: submission(),
    };
    mockedProfile.getLatestMetrics.mockResolvedValueOnce([entry]);
    mockedProfile.listMetricSubmissions.mockRejectedValueOnce(new Error("history fetch failed"));

    render(<CreatorAnalyticsPage />);

    expect(await screen.findByText("Couldn't load your analytics")).toBeInTheDocument();
  });
});
