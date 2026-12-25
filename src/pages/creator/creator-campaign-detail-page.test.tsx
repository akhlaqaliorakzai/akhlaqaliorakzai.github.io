import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import CreatorCampaignDetailPage from "./creator-campaign-detail-page";
import { creatorCampaignsService } from "@/services/creator-campaigns.service";
import { ApiError } from "@/services/api-client";
import type { Campaign } from "@/types/campaign-management";

vi.mock("@/services/creator-campaigns.service", () => ({
  creatorCampaignsService: {
    get: vi.fn(),
    apply: vi.fn(),
    myApplications: vi.fn(),
    myParticipations: vi.fn(),
    listDeliverables: vi.fn(),
    mySubmissions: vi.fn(),
  },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mocked = vi.mocked(creatorCampaignsService);

function campaign(overrides: Partial<Campaign> = {}): Campaign {
  return {
    id: "campaign-1",
    brandId: "brand-1",
    createdByUserId: "admin-1",
    title: "Launch Campaign",
    slug: "launch-campaign",
    description: "A full description.",
    objective: "Grow reach",
    status: "ACTIVE",
    reviewStatus: null,
    startDate: null,
    endDate: null,
    applicationDeadline: null,
    requirements: [],
    eligibilityCriteria: [],
    targetPlatforms: [],
    deliverableSummary: null,
    referenceLinks: [],
    budgetAmount: null,
    currency: "USD",
    participantLimit: null,
    submissionInstructions: null,
    requiresBrandApproval: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    brand: { id: "brand-1", companyName: "Acme Co" },
    ...overrides,
  };
}

function renderPage(id = "campaign-1") {
  return render(
    <MemoryRouter initialEntries={[`/app/creator/campaigns/${id}`]}>
      <Routes>
        <Route path="/app/creator/campaigns/:id" element={<CreatorCampaignDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

/** Renders the real page alongside a same-route sibling link so a click can change `:id` without unmounting the page — the exact scenario a stale in-flight request needs to survive. */
function renderWithNavigation(firstId: string, secondId: string) {
  function Harness() {
    return (
      <>
        <Link to={`/app/creator/campaigns/${secondId}`}>Go to other campaign</Link>
        <CreatorCampaignDetailPage />
      </>
    );
  }
  return render(
    <MemoryRouter initialEntries={[`/app/creator/campaigns/${firstId}`]}>
      <Routes>
        <Route path="/app/creator/campaigns/:id" element={<Harness />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mocked.get.mockReset();
  mocked.apply.mockReset();
  mocked.myApplications.mockReset().mockResolvedValue({ applications: [] });
  mocked.myParticipations.mockReset().mockResolvedValue({ participations: [] });
  mocked.listDeliverables.mockReset().mockResolvedValue({ deliverables: [] });
  mocked.mySubmissions.mockReset().mockResolvedValue({ submissions: [] });
});

describe("CreatorCampaignDetailPage: Apply button respects the application deadline", () => {
  it("shows the Apply action when there's no deadline at all", async () => {
    mocked.get.mockResolvedValue({ campaign: campaign({ applicationDeadline: null }) });
    renderPage();
    expect(await screen.findByRole("button", { name: /apply/i })).toBeInTheDocument();
  });

  it("shows the Apply action when the deadline hasn't passed yet", async () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    mocked.get.mockResolvedValue({ campaign: campaign({ applicationDeadline: future }) });
    renderPage();
    expect(await screen.findByRole("button", { name: /apply/i })).toBeInTheDocument();
  });

  it("hides the Apply action and explains why once the deadline has passed", async () => {
    const past = new Date(Date.now() - 86_400_000).toISOString();
    mocked.get.mockResolvedValue({ campaign: campaign({ applicationDeadline: past }) });
    renderPage();

    expect(await screen.findByText(/deadline has passed/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /apply/i })).not.toBeInTheDocument();
  });
});

describe("CreatorCampaignDetailPage: loading", () => {
  it("shows a loading spinner (not a blank page) before the request resolves", () => {
    mocked.get.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderPage();

    expect(container.querySelector(".animate-spin")).toBeInTheDocument();
    expect(screen.queryByText("Launch Campaign")).not.toBeInTheDocument();
  });
});

describe("CreatorCampaignDetailPage: successful rendering", () => {
  it("renders the title, status badge, and description once the request resolves", async () => {
    mocked.get.mockResolvedValueOnce({ campaign: campaign() });
    renderPage();

    expect(await screen.findByText("Launch Campaign")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("A full description.")).toBeInTheDocument();
  });

  it("keeps the existing back-to-campaigns navigation link intact", async () => {
    mocked.get.mockResolvedValueOnce({ campaign: campaign() });
    renderPage();

    await screen.findByText("Launch Campaign");
    expect(screen.getByRole("link", { name: /back to campaigns/i })).toHaveAttribute(
      "href",
      "/app/creator/campaigns",
    );
  });
});

describe("CreatorCampaignDetailPage: not-found vs. unexpected failure", () => {
  it("shows the dead-end 'Campaign not found' message (no Retry) on a genuine 404", async () => {
    mocked.get.mockRejectedValueOnce(new ApiError(404, "Campaign not found."));
    renderPage();

    expect(await screen.findByText("Campaign not found")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to campaigns/i })).toHaveAttribute(
      "href",
      "/app/creator/campaigns",
    );
    expect(screen.queryByRole("button", { name: /retry/i })).not.toBeInTheDocument();
  });

  it("shows a retry-able error state (not 'not found') on a network failure", async () => {
    mocked.get.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    renderPage();

    expect(await screen.findByText("Couldn't load this campaign")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText("Campaign not found")).not.toBeInTheDocument();
    expect(screen.queryByText(/failed to fetch/i)).not.toBeInTheDocument();
  });

  it("shows a retry-able error state on an HTTP 500", async () => {
    mocked.get.mockRejectedValueOnce(new ApiError(500, "Internal error"));
    renderPage();

    expect(await screen.findByText("Couldn't load this campaign")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText("Campaign not found")).not.toBeInTheDocument();
  });

  it("shows a retry-able error state on an unexpected exception, and it remains recoverable", async () => {
    mocked.get.mockRejectedValueOnce(new Error("something unexpected"));
    renderPage();

    expect(await screen.findByText("Couldn't load this campaign")).toBeInTheDocument();
    expect(screen.queryByText(/something unexpected/i)).not.toBeInTheDocument();
  });
});

describe("CreatorCampaignDetailPage: retry behavior", () => {
  it("retry re-calls the request and renders the campaign on success", async () => {
    const user = userEvent.setup();
    mocked.get.mockRejectedValueOnce(new ApiError(500, "Internal error"));
    renderPage();
    await screen.findByText("Couldn't load this campaign");

    mocked.get.mockResolvedValueOnce({ campaign: campaign() });
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Launch Campaign")).toBeInTheDocument());
    expect(mocked.get).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mocked.get.mockRejectedValueOnce(new ApiError(500, "first failure"));
    renderPage();
    await screen.findByText("Couldn't load this campaign");

    mocked.get.mockRejectedValueOnce(new ApiError(500, "second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mocked.get).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load this campaign")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });

  it("never issues a second request from a follow-up click while a retry is still pending", async () => {
    const user = userEvent.setup();
    mocked.get.mockRejectedValueOnce(new ApiError(500, "Internal error"));
    renderPage();
    await screen.findByText("Couldn't load this campaign");

    mocked.get.mockReturnValueOnce(new Promise(() => {}));
    const retryButton = screen.getByRole("button", { name: /retry/i });
    await user.click(retryButton);
    await waitFor(() => expect(retryButton).toBeDisabled());

    await user.click(retryButton);

    expect(mocked.get).toHaveBeenCalledTimes(2);
  });
});

describe("CreatorCampaignDetailPage: stale-response protection across a route id change", () => {
  it("loads the newly selected campaign when the route id changes", async () => {
    const user = userEvent.setup();
    mocked.get.mockResolvedValueOnce({ campaign: campaign() });
    mocked.get.mockResolvedValueOnce({
      campaign: campaign({ id: "campaign-2", title: "Summer Push" }),
    });

    renderWithNavigation("campaign-1", "campaign-2");
    await screen.findByText("Launch Campaign");

    await user.click(screen.getByRole("link", { name: /go to other campaign/i }));

    await waitFor(() => expect(screen.getByText("Summer Push")).toBeInTheDocument());
    expect(mocked.get).toHaveBeenCalledTimes(2);
  });

  it("does not let a slow, now-stale request for the previous id overwrite the newer campaign's data", async () => {
    const user = userEvent.setup();
    let resolveFirst!: (value: { campaign: Campaign }) => void;
    const pendingFirst = new Promise<{ campaign: Campaign }>((resolve) => {
      resolveFirst = resolve;
    });
    mocked.get.mockReturnValueOnce(pendingFirst);
    mocked.get.mockResolvedValueOnce({
      campaign: campaign({ id: "campaign-2", title: "Summer Push" }),
    });

    renderWithNavigation("campaign-1", "campaign-2");

    await user.click(screen.getByRole("link", { name: /go to other campaign/i }));
    await screen.findByText("Summer Push");

    // The slow first request (for campaign-1) finally resolves — it must be
    // discarded, not overwrite campaign-2's already-rendered, newer data.
    resolveFirst({ campaign: campaign({ id: "campaign-1", title: "Launch Campaign" }) });

    await waitFor(() => expect(mocked.get).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Summer Push")).toBeInTheDocument();
    expect(screen.queryByText("Launch Campaign")).not.toBeInTheDocument();
  });

  it("clears a previous id's 'not found' state when navigating to a different, loading campaign", async () => {
    const user = userEvent.setup();
    mocked.get.mockRejectedValueOnce(new ApiError(404, "Campaign not found."));
    let resolveSecond!: (value: { campaign: Campaign }) => void;
    const pendingSecond = new Promise<{ campaign: Campaign }>((resolve) => {
      resolveSecond = resolve;
    });
    mocked.get.mockReturnValueOnce(pendingSecond);

    renderWithNavigation("campaign-missing", "campaign-2");
    await screen.findByText("Campaign not found");

    await user.click(screen.getByRole("link", { name: /go to other campaign/i }));

    // Mid-flight for campaign-2: must show loading, not the stale "not found" from campaign-missing.
    expect(screen.queryByText("Campaign not found")).not.toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).toBeInTheDocument();

    resolveSecond({ campaign: campaign({ id: "campaign-2", title: "Summer Push" }) });
    await waitFor(() => expect(screen.getByText("Summer Push")).toBeInTheDocument());
  });
});

describe("CreatorCampaignDetailPage: Defect B regression — success acknowledgment must survive the parent's own relationship refresh", () => {
  const PERSISTED_APPLICATION = {
    id: "app-1",
    campaignId: "campaign-1",
    creatorProfileId: "creator-1",
    status: "PENDING" as const,
    message: null,
    reviewedByUserId: null,
    reviewNote: null,
    reviewedAt: null,
    withdrawnAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };

  it("reproduces and fixes the race: a fast-resolving refreshRelationship() must not unmount the dialog before its success view is shown", async () => {
    const user = userEvent.setup();
    mocked.get.mockResolvedValueOnce({ campaign: campaign({ applicationDeadline: null }) });
    renderPage();
    await screen.findByText("Launch Campaign");

    mocked.apply.mockResolvedValueOnce({ application: PERSISTED_APPLICATION });
    // The defect: refreshRelationship() (triggered by onApplied) calls
    // myApplications(), and once it resolves with the new application, the
    // parent's own `!application` render guard used to unmount
    // <CreatorApplyDialog> — and its internal success view — entirely.
    // Resolving this *immediately* (not a rejection, not a hang) reproduces
    // the exact race deterministically: without the fix, the assertions
    // below fail because the dialog (and "Application submitted"/"Done")
    // are gone from the DOM by the time they run.
    mocked.myApplications.mockResolvedValueOnce({ applications: [PERSISTED_APPLICATION] });

    await user.click(screen.getByRole("button", { name: /apply to this campaign/i }));
    await user.click(screen.getByRole("button", { name: /submit application/i }));

    // The application really was persisted — this isn't a workaround that
    // only checks a page-level toast; it asserts the dialog's own internal
    // acknowledgment survives.
    await waitFor(() => expect(mocked.myApplications).toHaveBeenCalled());
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Application submitted")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();
  });

  it("the creator can dismiss the acknowledgment, and the page then shows the correct post-submission state", async () => {
    const user = userEvent.setup();
    mocked.get.mockResolvedValueOnce({ campaign: campaign({ applicationDeadline: null }) });
    renderPage();
    await screen.findByText("Launch Campaign");

    mocked.apply.mockResolvedValueOnce({ application: PERSISTED_APPLICATION });
    mocked.myApplications.mockResolvedValueOnce({ applications: [PERSISTED_APPLICATION] });

    await user.click(screen.getByRole("button", { name: /apply to this campaign/i }));
    await user.click(screen.getByRole("button", { name: /submit application/i }));
    await screen.findByText("Application submitted");

    await user.click(screen.getByRole("button", { name: "Done" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    // The "Apply" trigger never comes back, and the real post-submission
    // status badge (driven by the now-refreshed `application` state) shows.
    expect(screen.queryByRole("button", { name: /apply to this campaign/i })).not.toBeInTheDocument();
    expect(screen.getByText("Your application:")).toBeInTheDocument();
    expect(screen.getByText("Pending")).toBeInTheDocument();
  });

  it("a creator who already applied in an earlier session never sees the Apply trigger at all", async () => {
    mocked.get.mockResolvedValueOnce({ campaign: campaign({ applicationDeadline: null }) });
    mocked.myApplications.mockResolvedValue({ applications: [PERSISTED_APPLICATION] });
    renderPage();

    await screen.findByText("Launch Campaign");
    expect(screen.queryByRole("button", { name: /apply to this campaign/i })).not.toBeInTheDocument();
    expect(screen.getByText("Your application:")).toBeInTheDocument();
  });

  it("a failed submission never shows the success view, and the form remains available for retry", async () => {
    const user = userEvent.setup();
    mocked.get.mockResolvedValueOnce({ campaign: campaign({ applicationDeadline: null }) });
    renderPage();
    await screen.findByText("Launch Campaign");

    mocked.apply.mockRejectedValueOnce(new ApiError(409, "This campaign is not currently accepting applications."));

    await user.click(screen.getByRole("button", { name: /apply to this campaign/i }));
    await user.click(screen.getByRole("button", { name: /submit application/i }));

    await waitFor(() => expect(mocked.apply).toHaveBeenCalledTimes(1));
    expect(screen.queryByText("Application submitted")).not.toBeInTheDocument();
    // onApplied/refreshRelationship never fires on failure — myApplications
    // was only called once, on mount, never a second time for this attempt.
    expect(mocked.myApplications).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: /submit application/i })).toBeInTheDocument();

    // Retry succeeds normally afterward.
    mocked.apply.mockResolvedValueOnce({ application: PERSISTED_APPLICATION });
    mocked.myApplications.mockResolvedValueOnce({ applications: [PERSISTED_APPLICATION] });
    await user.click(screen.getByRole("button", { name: /submit application/i }));

    expect(await screen.findByText("Application submitted")).toBeInTheDocument();
    expect(mocked.apply).toHaveBeenCalledTimes(2);
  });

  it("never submits the application twice even if the trigger could somehow be clicked again mid-flight", async () => {
    const user = userEvent.setup();
    mocked.get.mockResolvedValueOnce({ campaign: campaign({ applicationDeadline: null }) });
    renderPage();
    await screen.findByText("Launch Campaign");

    mocked.apply.mockReturnValueOnce(new Promise(() => {}));
    await user.click(screen.getByRole("button", { name: /apply to this campaign/i }));
    const submitButton = screen.getByRole("button", { name: /submit application/i });
    await user.click(submitButton);
    await waitFor(() => expect(submitButton).toBeDisabled());
    await user.click(submitButton);

    expect(mocked.apply).toHaveBeenCalledTimes(1);
  });
});

describe("CreatorCampaignDetailPage: a failed secondary refresh after a successful action", () => {
  it("never implies the application itself failed, and preserves the loaded campaign, when the post-apply relationship refresh fails", async () => {
    const user = userEvent.setup();
    const { toast } = await import("sonner");
    mocked.get.mockResolvedValueOnce({ campaign: campaign({ applicationDeadline: null }) });
    renderPage();
    await screen.findByText("Launch Campaign");

    mocked.apply.mockResolvedValueOnce({
      application: {
        id: "app-1",
        campaignId: "campaign-1",
        creatorProfileId: "creator-1",
        status: "PENDING",
        message: null,
        reviewedByUserId: null,
        reviewNote: null,
        reviewedAt: null,
        withdrawnAt: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    });
    // The post-apply refreshRelationship() call fails.
    mocked.myApplications.mockRejectedValueOnce(new Error("network blip"));

    await user.click(screen.getByRole("button", { name: /apply to this campaign/i }));
    await user.click(screen.getByRole("button", { name: /submit application/i }));

    // The apply action itself succeeded (its own dialog + toast say so).
    expect(await screen.findByText("Application submitted")).toBeInTheDocument();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Application submitted"));

    // The failed background refresh gets its own, distinct feedback...
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't refresh your application status", expect.objectContaining({ description: "Showing what was last loaded." })),
    );
    // ...and never replaces the still-fully-loaded campaign with an error.
    expect(screen.getByText("Launch Campaign")).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load this campaign")).not.toBeInTheDocument();
    expect(screen.queryByText("Campaign not found")).not.toBeInTheDocument();
  });
});
