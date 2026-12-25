import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AdminSubmissionsPanel } from "./admin-submissions-panel";
import { adminCampaignsService } from "@/services/admin-campaigns.service";
import type { Submission } from "@/types/campaign-management";
import type { PaginatedResult } from "@/types/campaign-management";

vi.mock("@/services/admin-campaigns.service", () => ({
  adminCampaignsService: { listSubmissions: vi.fn(), reviewSubmission: vi.fn() },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockedService = vi.mocked(adminCampaignsService);

function submission(overrides: Partial<Submission> = {}): Submission {
  return {
    id: "s1",
    campaignId: "c1",
    participantId: "p1",
    deliverableId: "d1",
    status: "SUBMITTED",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    versions: [
      {
        id: "v1",
        submissionId: "s1",
        versionNumber: 1,
        postUrl: "https://x.com/post/1",
        platform: "X",
        caption: "Check this out",
        notes: null,
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ],
    reviews: [],
    deliverable: { id: "d1", title: "Post a thread", platform: "X", dueDate: null },
    participant: { id: "p1", creatorProfileId: "creator-1", creatorProfile: { displayName: "Creator One" } },
    campaign: { id: "c1", title: "Summer Launch", slug: "summer-launch", requiresBrandApproval: false, brandId: "brand-1" },
    ...overrides,
  };
}

function resultOf(items: Submission[]): PaginatedResult<Submission> {
  return { items, page: 1, pageSize: 50, total: items.length, totalPages: 1 };
}

beforeEach(() => {
  mockedService.listSubmissions.mockReset();
  mockedService.reviewSubmission.mockReset();
});

describe("AdminSubmissionsPanel: rendering", () => {
  it("renders a submission card with creator, deliverable, campaign title, and submitted post link", async () => {
    mockedService.listSubmissions.mockResolvedValueOnce(resultOf([submission()]));
    render(<AdminSubmissionsPanel />);

    expect(await screen.findByText("Creator One · Post a thread")).toBeInTheDocument();
    expect(screen.getByText(/Summer Launch/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /view submitted post/i })).toHaveAttribute(
      "href",
      "https://x.com/post/1",
    );
    expect(screen.getByText('"Check this out"')).toBeInTheDocument();
  });

  it("omits the campaign title when scoped to a single campaign via the campaignId prop", async () => {
    mockedService.listSubmissions.mockResolvedValueOnce(resultOf([submission()]));
    render(<AdminSubmissionsPanel campaignId="c1" />);

    await screen.findByText("Creator One · Post a thread");
    expect(screen.queryByText(/Summer Launch/)).not.toBeInTheDocument();
    expect(mockedService.listSubmissions).toHaveBeenCalledWith({ campaignId: "c1", pageSize: 50 });
  });

  it("shows the empty state when there are no submissions", async () => {
    mockedService.listSubmissions.mockResolvedValueOnce(resultOf([]));
    render(<AdminSubmissionsPanel />);

    expect(await screen.findByText("No submissions yet")).toBeInTheDocument();
  });

  it("does not render action buttons for a submission that isn't awaiting review (e.g. already APPROVED)", async () => {
    mockedService.listSubmissions.mockResolvedValueOnce(resultOf([submission({ status: "APPROVED" })]));
    render(<AdminSubmissionsPanel />);

    await screen.findByText("Creator One · Post a thread");
    expect(screen.queryByRole("button", { name: /approve|reject|request changes|forward to brand/i })).not.toBeInTheDocument();
  });

  it("renders review history when present", async () => {
    mockedService.listSubmissions.mockResolvedValueOnce(
      resultOf([
        submission({
          status: "CHANGES_REQUESTED",
          reviews: [
            {
              id: "r1",
              submissionId: "s1",
              reviewerUserId: "admin-1",
              reviewerRole: "ADMIN",
              decision: "CHANGES_REQUESTED",
              comments: "Fix the caption",
              previousStatus: "SUBMITTED",
              newStatus: "CHANGES_REQUESTED",
              createdAt: "2026-01-02T00:00:00.000Z",
            },
          ],
        }),
      ]),
    );
    render(<AdminSubmissionsPanel />);

    await screen.findByText("Creator One · Post a thread");
    expect(screen.getByText(/Admin · CHANGES_REQUESTED/)).toBeInTheDocument();
    expect(screen.getByText(/Fix the caption/)).toBeInTheDocument();
  });
});

describe("AdminSubmissionsPanel: requiresBrandApproval branching", () => {
  it("shows 'Forward to brand' (not 'Approve') when the campaign requires brand approval", async () => {
    mockedService.listSubmissions.mockResolvedValueOnce(
      resultOf([submission({ campaign: { id: "c1", title: "Summer Launch", slug: "summer-launch", requiresBrandApproval: true, brandId: "brand-1" } })]),
    );
    render(<AdminSubmissionsPanel />);

    await screen.findByText("Creator One · Post a thread");
    expect(screen.getByRole("button", { name: /forward to brand/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^approve$/i })).not.toBeInTheDocument();
  });

  it("shows 'Approve' (not 'Forward to brand') when the campaign does not require brand approval", async () => {
    mockedService.listSubmissions.mockResolvedValueOnce(resultOf([submission({ campaign: { id: "c1", title: "Summer Launch", slug: "summer-launch", requiresBrandApproval: false, brandId: "brand-1" } })]));
    render(<AdminSubmissionsPanel />);

    await screen.findByText("Creator One · Post a thread");
    expect(screen.getByRole("button", { name: /^approve$/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /forward to brand/i })).not.toBeInTheDocument();
  });

  it("always shows 'Request changes' and 'Reject' regardless of requiresBrandApproval", async () => {
    mockedService.listSubmissions.mockResolvedValueOnce(resultOf([submission()]));
    render(<AdminSubmissionsPanel />);

    await screen.findByText("Creator One · Post a thread");
    expect(screen.getByRole("button", { name: /request changes/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^reject$/i })).toBeInTheDocument();
  });
});

describe("AdminSubmissionsPanel: review actions invoke the correct service call", () => {
  it("Approve calls reviewSubmission with APPROVE, the submission id, and the typed comment", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValueOnce(resultOf([submission()]));
    mockedService.reviewSubmission.mockResolvedValueOnce({ submission: submission({ status: "APPROVED" }) });
    render(<AdminSubmissionsPanel />);
    await screen.findByText("Creator One · Post a thread");

    await user.type(screen.getByPlaceholderText(/optional comments/i), "Looks great");
    mockedService.listSubmissions.mockResolvedValueOnce(resultOf([submission({ status: "APPROVED" })]));
    await user.click(screen.getByRole("button", { name: /^approve$/i }));

    await waitFor(() =>
      expect(mockedService.reviewSubmission).toHaveBeenCalledWith("s1", "APPROVE", "Looks great"),
    );
  });

  it("Reject calls reviewSubmission with REJECT and the submission id", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValueOnce(resultOf([submission()]));
    mockedService.reviewSubmission.mockResolvedValueOnce({ submission: submission({ status: "REJECTED" }) });
    render(<AdminSubmissionsPanel />);
    await screen.findByText("Creator One · Post a thread");

    mockedService.listSubmissions.mockResolvedValueOnce(resultOf([submission({ status: "REJECTED" })]));
    await user.click(screen.getByRole("button", { name: /^reject$/i }));

    await waitFor(() =>
      expect(mockedService.reviewSubmission).toHaveBeenCalledWith("s1", "REJECT", undefined),
    );
  });

  it("Request changes calls reviewSubmission with REQUEST_CHANGES and the submission id", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValueOnce(resultOf([submission()]));
    mockedService.reviewSubmission.mockResolvedValueOnce({ submission: submission({ status: "CHANGES_REQUESTED" }) });
    render(<AdminSubmissionsPanel />);
    await screen.findByText("Creator One · Post a thread");

    mockedService.listSubmissions.mockResolvedValueOnce(resultOf([submission({ status: "CHANGES_REQUESTED" })]));
    await user.click(screen.getByRole("button", { name: /request changes/i }));

    await waitFor(() =>
      expect(mockedService.reviewSubmission).toHaveBeenCalledWith("s1", "REQUEST_CHANGES", undefined),
    );
  });

  it("Forward to brand calls reviewSubmission with FORWARD_TO_BRAND when the campaign requires brand approval", async () => {
    const user = userEvent.setup();
    const brandApprovalSubmission = submission({
      campaign: { id: "c1", title: "Summer Launch", slug: "summer-launch", requiresBrandApproval: true, brandId: "brand-1" },
    });
    mockedService.listSubmissions.mockResolvedValueOnce(resultOf([brandApprovalSubmission]));
    mockedService.reviewSubmission.mockResolvedValueOnce({
      submission: { ...brandApprovalSubmission, status: "BRAND_REVIEW" },
    });
    render(<AdminSubmissionsPanel />);
    await screen.findByText("Creator One · Post a thread");

    mockedService.listSubmissions.mockResolvedValueOnce(resultOf([{ ...brandApprovalSubmission, status: "BRAND_REVIEW" }]));
    await user.click(screen.getByRole("button", { name: /forward to brand/i }));

    await waitFor(() =>
      expect(mockedService.reviewSubmission).toHaveBeenCalledWith("s1", "FORWARD_TO_BRAND", undefined),
    );
  });
});

describe("AdminSubmissionsPanel: success refreshes the list", () => {
  it("re-fetches submissions after a successful action, reflecting the new status", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValueOnce(resultOf([submission()]));
    mockedService.reviewSubmission.mockResolvedValueOnce({ submission: submission({ status: "APPROVED" }) });
    render(<AdminSubmissionsPanel />);
    await screen.findByText("Creator One · Post a thread");

    mockedService.listSubmissions.mockResolvedValueOnce(resultOf([submission({ status: "APPROVED" })]));
    await user.click(screen.getByRole("button", { name: /^approve$/i }));

    await waitFor(() => expect(mockedService.listSubmissions).toHaveBeenCalledTimes(2));
    // Once approved, the action buttons disappear (canAct is false for APPROVED).
    await waitFor(() => expect(screen.queryByRole("button", { name: /^approve$/i })).not.toBeInTheDocument());
  });
});

describe("AdminSubmissionsPanel: failure handling", () => {
  it("shows an error toast when a review action fails, and never silently removes the submission", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValueOnce(resultOf([submission()]));
    mockedService.reviewSubmission.mockRejectedValueOnce(new Error("network down"));
    render(<AdminSubmissionsPanel />);
    await screen.findByText("Creator One · Post a thread");

    await user.click(screen.getByRole("button", { name: /^approve$/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't update submission", expect.anything()));
    // The submission (and its action buttons) are still visible — a failed
    // action never silently drops it from the list or leaves a blank panel.
    expect(screen.getByText("Creator One · Post a thread")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^approve$/i })).toBeInTheDocument();
    // listSubmissions was never called a second time, since the action's
    // own catch block doesn't call refresh() on failure.
    expect(mockedService.listSubmissions).toHaveBeenCalledTimes(1);
  });

  it("re-enables the action buttons after a failed action (not stuck in the 'acting' state)", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValueOnce(resultOf([submission()]));
    mockedService.reviewSubmission.mockRejectedValueOnce(new Error("network down"));
    render(<AdminSubmissionsPanel />);
    await screen.findByText("Creator One · Post a thread");

    const approveButton = screen.getByRole("button", { name: /^approve$/i });
    await user.click(approveButton);

    await waitFor(() => expect(approveButton).not.toBeDisabled());
  });

  it("does not throw an unhandled rejection when the refresh triggered by a successful action itself fails", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.listSubmissions.mockResolvedValueOnce(resultOf([submission()]));
    mockedService.reviewSubmission.mockResolvedValueOnce({ submission: submission({ status: "APPROVED" }) });
    render(<AdminSubmissionsPanel />);
    await screen.findByText("Creator One · Post a thread");

    // The action itself succeeds, but the resulting refresh() call fails.
    mockedService.listSubmissions.mockRejectedValueOnce(new Error("network down"));
    await user.click(screen.getByRole("button", { name: /^approve$/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't load submissions", expect.anything()));
    // The previously-rendered submission is still on screen — the failed
    // refresh never cleared it.
    expect(screen.getByText("Creator One · Post a thread")).toBeInTheDocument();
  });
});

describe("AdminSubmissionsPanel: initial load failure — persistent, retryable error", () => {
  it("shows a retry-able error state, not a permanent skeleton, when the initial load fails", async () => {
    mockedService.listSubmissions.mockRejectedValueOnce(new Error("network down"));
    render(<AdminSubmissionsPanel />);

    expect(await screen.findByText("Couldn't load submissions")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("never leaves a stuck skeleton once the failed initial load settles", async () => {
    mockedService.listSubmissions.mockRejectedValueOnce(new Error("network down"));
    const { container } = render(<AdminSubmissionsPanel />);

    await screen.findByText("Couldn't load submissions");
    expect(container.querySelector(".animate-pulse")).not.toBeInTheDocument();
  });

  it("retry re-calls the request and renders the submissions on success", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockRejectedValueOnce(new Error("down"));
    render(<AdminSubmissionsPanel />);
    await screen.findByText("Couldn't load submissions");

    mockedService.listSubmissions.mockResolvedValueOnce(resultOf([submission()]));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Creator One · Post a thread")).toBeInTheDocument());
    expect(mockedService.listSubmissions).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedService.listSubmissions.mockRejectedValueOnce(new Error("first failure"));
    render(<AdminSubmissionsPanel />);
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
    render(<AdminSubmissionsPanel />);
    await screen.findByText("Couldn't load submissions");

    mockedService.listSubmissions.mockReturnValueOnce(new Promise(() => {}));
    const retryButton = screen.getByRole("button", { name: /retry/i });
    await user.click(retryButton);
    await waitFor(() => expect(retryButton).toBeDisabled());

    await user.click(retryButton);

    expect(mockedService.listSubmissions).toHaveBeenCalledTimes(2);
  });
});
