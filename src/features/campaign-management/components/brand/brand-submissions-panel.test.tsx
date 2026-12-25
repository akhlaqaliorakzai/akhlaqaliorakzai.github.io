import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Toaster } from "sonner";
import { BrandSubmissionsPanel } from "./brand-submissions-panel";
import { brandCampaignsService } from "@/services/brand-campaigns.service";
import type { Submission } from "@/types/campaign-management";

vi.mock("@/services/brand-campaigns.service", () => ({
  brandCampaignsService: {
    listSubmissions: vi.fn(),
    reviewSubmission: vi.fn(),
  },
}));

const mockedService = vi.mocked(brandCampaignsService);

function submission(overrides: Partial<Submission> = {}): Submission {
  return {
    id: "submission-1",
    campaignId: "campaign-1",
    participantId: "participant-1",
    deliverableId: "deliverable-1",
    status: "BRAND_REVIEW",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    versions: [
      { id: "v1", submissionId: "submission-1", versionNumber: 1, postUrl: "https://x.com/post/1", platform: "X", caption: null, notes: null, createdAt: "2026-01-01T00:00:00.000Z" },
    ],
    reviews: [],
    deliverable: { id: "deliverable-1", title: "Launch post", platform: "X", dueDate: null },
    participant: { id: "participant-1", creatorProfileId: "creator-1", creatorProfile: { displayName: "Jordan Lee" } },
    campaign: { id: "campaign-1", title: "Spring Launch", slug: "spring-launch", requiresBrandApproval: true, brandId: "brand-1" },
    ...overrides,
  };
}

function renderPanel(campaignId = "campaign-1") {
  return render(
    <>
      <BrandSubmissionsPanel campaignId={campaignId} />
      <Toaster />
    </>,
  );
}

beforeEach(() => {
  mockedService.listSubmissions.mockReset();
  mockedService.reviewSubmission.mockReset();
});

describe("BrandSubmissionsPanel: loading", () => {
  it("shows a loading skeleton (not a blank area) before the request resolves", () => {
    mockedService.listSubmissions.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderPanel();

    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
    expect(screen.queryByText("Jordan Lee", { exact: false })).not.toBeInTheDocument();
  });
});

describe("BrandSubmissionsPanel: successful loading and review actions (unchanged)", () => {
  it("renders submissions once the request resolves", async () => {
    mockedService.listSubmissions.mockResolvedValueOnce({ items: [submission()], page: 1, pageSize: 50, total: 1, totalPages: 1 });
    renderPanel();

    expect(await screen.findByText(/Jordan Lee/)).toBeInTheDocument();
    expect(screen.getByText(/Launch post/)).toBeInTheDocument();
  });

  it("shows the legitimate empty state when there are no submissions", async () => {
    mockedService.listSubmissions.mockResolvedValueOnce({ items: [], page: 1, pageSize: 50, total: 0, totalPages: 1 });
    renderPanel();

    expect(await screen.findByText("No submissions yet")).toBeInTheDocument();
  });

  it("approves a submission and refreshes the list", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValueOnce({ items: [submission()], page: 1, pageSize: 50, total: 1, totalPages: 1 });
    mockedService.reviewSubmission.mockResolvedValueOnce({ submission: submission({ status: "APPROVED" }) });
    mockedService.listSubmissions.mockResolvedValueOnce({ items: [submission({ status: "APPROVED" })], page: 1, pageSize: 50, total: 1, totalPages: 1 });
    renderPanel();
    await screen.findByText(/Jordan Lee/);

    await user.click(screen.getByRole("button", { name: /approve/i }));

    await waitFor(() => expect(mockedService.reviewSubmission).toHaveBeenCalledWith("submission-1", "APPROVE", undefined));
    await waitFor(() => expect(mockedService.listSubmissions).toHaveBeenCalledTimes(2));
  });
});

describe("BrandSubmissionsPanel: reliability (initial load error/retry)", () => {
  it("shows a retry-able error state, not a permanent skeleton, when the initial load fails", async () => {
    mockedService.listSubmissions.mockRejectedValueOnce(new Error("network down"));
    renderPanel();

    expect(await screen.findByText("Couldn't load submissions")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("never leaves a stuck skeleton once the failed initial load settles", async () => {
    mockedService.listSubmissions.mockRejectedValueOnce(new Error("network down"));
    const { container } = renderPanel();

    await screen.findByText("Couldn't load submissions");
    expect(container.querySelector(".animate-pulse")).not.toBeInTheDocument();
  });

  it("shows a retry-able error state on an HTTP 500", async () => {
    mockedService.listSubmissions.mockRejectedValueOnce(new Error("Internal error"));
    renderPanel();

    expect(await screen.findByText("Couldn't load submissions")).toBeInTheDocument();
  });

  it("retry re-calls the request and renders the submissions on success", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockRejectedValueOnce(new Error("down"));
    renderPanel();
    await screen.findByText("Couldn't load submissions");

    mockedService.listSubmissions.mockResolvedValueOnce({ items: [submission()], page: 1, pageSize: 50, total: 1, totalPages: 1 });
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText(/Jordan Lee/)).toBeInTheDocument());
    expect(mockedService.listSubmissions).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockRejectedValueOnce(new Error("first failure"));
    renderPanel();
    await screen.findByText("Couldn't load submissions");

    mockedService.listSubmissions.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedService.listSubmissions).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load submissions")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("disables the retry button while a retry is pending, so a duplicate click never issues a second concurrent request", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockRejectedValueOnce(new Error("down"));
    renderPanel();
    await screen.findByText("Couldn't load submissions");

    mockedService.listSubmissions.mockReturnValueOnce(new Promise(() => {}));
    const retryButton = screen.getByRole("button", { name: /retry/i });
    await user.click(retryButton);
    await waitFor(() => expect(retryButton).toBeDisabled());

    await user.click(retryButton);

    expect(mockedService.listSubmissions).toHaveBeenCalledTimes(2);
  });
});

describe("BrandSubmissionsPanel: a post-review refresh failure preserves the visible list", () => {
  it("shows a toast (not a full-panel error) and keeps the last-loaded submissions when the refresh after a successful review fails", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValueOnce({ items: [submission()], page: 1, pageSize: 50, total: 1, totalPages: 1 });
    mockedService.reviewSubmission.mockResolvedValueOnce({ submission: submission({ status: "APPROVED" }) });
    mockedService.listSubmissions.mockRejectedValueOnce(new Error("network blip"));
    renderPanel();
    await screen.findByText(/Jordan Lee/);

    await user.click(screen.getByRole("button", { name: /approve/i }));

    await waitFor(() => expect(mockedService.listSubmissions).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(/couldn't refresh submissions/i)).toBeInTheDocument();
    // The review action itself already succeeded and the previously-loaded
    // submission is still visible — a stale background refresh must not
    // replace it with a full-panel error.
    expect(screen.getByText(/Jordan Lee/)).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load submissions")).not.toBeInTheDocument();
  });
});
