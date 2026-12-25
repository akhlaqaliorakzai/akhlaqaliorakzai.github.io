import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AdminCampaignReviewPanel } from "./admin-campaign-review-panel";
import { adminCampaignsService } from "@/services/admin-campaigns.service";
import type { Campaign, CampaignReview, CampaignReviewStatus } from "@/types/campaign-management";

vi.mock("@/services/admin-campaigns.service", () => ({
  adminCampaignsService: { reviewCampaign: vi.fn(), changeStatus: vi.fn() },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockedService = vi.mocked(adminCampaignsService);

function campaign(overrides: Partial<Campaign> = {}): Campaign {
  return {
    id: "c1",
    brandId: "brand-1",
    createdByUserId: "brand-user-1",
    title: "Summer Launch",
    slug: "summer-launch",
    description: "A campaign",
    objective: "Grow awareness",
    status: "DRAFT",
    reviewStatus: "PENDING_REVIEW",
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
    ...overrides,
  };
}

function review(overrides: Partial<CampaignReview> = {}): CampaignReview {
  return {
    id: "r1",
    campaignId: "c1",
    reviewerUserId: "admin-1",
    decision: "CHANGES_REQUESTED",
    comments: "Please clarify the objective",
    previousStatus: "PENDING_REVIEW",
    newStatus: "CHANGES_REQUESTED",
    createdAt: "2026-01-01T00:00:00.000Z",
    reviewer: { email: "admin@example.com" },
    ...overrides,
  };
}

beforeEach(() => {
  mockedService.reviewCampaign.mockReset();
  mockedService.changeStatus.mockReset();
});

describe("AdminCampaignReviewPanel: rendering", () => {
  it("renders nothing for an Admin-created campaign (reviewStatus is null)", () => {
    const { container } = render(
      <AdminCampaignReviewPanel campaign={campaign({ reviewStatus: null })} reviews={[]} onChanged={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("renders the review status badge for a brand-submitted campaign", () => {
    render(<AdminCampaignReviewPanel campaign={campaign({ reviewStatus: "PENDING_REVIEW" })} reviews={[]} onChanged={vi.fn()} />);
    expect(screen.getByText("Pending admin review")).toBeInTheDocument();
  });

  it("renders review history with reviewer email, decision, and comments", () => {
    render(
      <AdminCampaignReviewPanel
        campaign={campaign({ reviewStatus: "CHANGES_REQUESTED" })}
        reviews={[review()]}
        onChanged={vi.fn()}
      />,
    );
    expect(screen.getByText("Review history")).toBeInTheDocument();
    expect(screen.getByText(/CHANGES_REQUESTED/)).toBeInTheDocument();
    expect(screen.getByText(/admin@example\.com/)).toBeInTheDocument();
    expect(screen.getByText(/Please clarify the objective/)).toBeInTheDocument();
  });

  it("renders no review history section when there are no reviews yet", () => {
    render(<AdminCampaignReviewPanel campaign={campaign({ reviewStatus: "PENDING_REVIEW" })} reviews={[]} onChanged={vi.fn()} />);
    expect(screen.queryByText("Review history")).not.toBeInTheDocument();
  });
});

describe("AdminCampaignReviewPanel: actions match reviewStatus", () => {
  it("shows Approve, Request changes, and Reject only when PENDING_REVIEW", () => {
    render(<AdminCampaignReviewPanel campaign={campaign({ reviewStatus: "PENDING_REVIEW" })} reviews={[]} onChanged={vi.fn()} />);
    expect(screen.getByRole("button", { name: /^approve$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /request changes/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^reject$/i })).toBeInTheDocument();
  });

  const nonActionableStatuses: CampaignReviewStatus[] = ["DRAFT", "CHANGES_REQUESTED", "APPROVED", "REJECTED"];
  for (const status of nonActionableStatuses) {
    it(`shows no action buttons when reviewStatus is ${status}`, () => {
      render(<AdminCampaignReviewPanel campaign={campaign({ reviewStatus: status })} reviews={[]} onChanged={vi.fn()} />);
      expect(screen.queryByRole("button", { name: /^approve$/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /request changes/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^reject$/i })).not.toBeInTheDocument();
    });
  }
});

describe("AdminCampaignReviewPanel: decisions call reviewCampaign with the correct arguments, no confirmation required", () => {
  it("Approve calls reviewCampaign with APPROVE and the typed comment, with no confirmation dialog", async () => {
    const user = userEvent.setup();
    mockedService.reviewCampaign.mockResolvedValueOnce({ campaign: campaign({ reviewStatus: "APPROVED" }) });
    render(<AdminCampaignReviewPanel campaign={campaign({ reviewStatus: "PENDING_REVIEW" })} reviews={[]} onChanged={vi.fn()} />);

    await user.type(screen.getByPlaceholderText(/optional comments/i), "Looks good");
    await user.click(screen.getByRole("button", { name: /^approve$/i }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(mockedService.reviewCampaign).toHaveBeenCalledWith("c1", "APPROVE", "Looks good"));
  });

  it("Reject calls reviewCampaign with REJECT and the typed comment", async () => {
    const user = userEvent.setup();
    mockedService.reviewCampaign.mockResolvedValueOnce({ campaign: campaign({ reviewStatus: "REJECTED" }) });
    render(<AdminCampaignReviewPanel campaign={campaign({ reviewStatus: "PENDING_REVIEW" })} reviews={[]} onChanged={vi.fn()} />);

    await user.type(screen.getByPlaceholderText(/optional comments/i), "Not a fit");
    await user.click(screen.getByRole("button", { name: /^reject$/i }));

    await waitFor(() => expect(mockedService.reviewCampaign).toHaveBeenCalledWith("c1", "REJECT", "Not a fit"));
  });

  it("Request changes calls reviewCampaign with REQUEST_CHANGES and the typed comment", async () => {
    const user = userEvent.setup();
    mockedService.reviewCampaign.mockResolvedValueOnce({ campaign: campaign({ reviewStatus: "CHANGES_REQUESTED" }) });
    render(<AdminCampaignReviewPanel campaign={campaign({ reviewStatus: "PENDING_REVIEW" })} reviews={[]} onChanged={vi.fn()} />);

    await user.type(screen.getByPlaceholderText(/optional comments/i), "Fix the dates");
    await user.click(screen.getByRole("button", { name: /request changes/i }));

    await waitFor(() => expect(mockedService.reviewCampaign).toHaveBeenCalledWith("c1", "REQUEST_CHANGES", "Fix the dates"));
  });

  it("comments are genuinely optional — an empty textarea sends undefined, not an empty string", async () => {
    const user = userEvent.setup();
    mockedService.reviewCampaign.mockResolvedValueOnce({ campaign: campaign({ reviewStatus: "APPROVED" }) });
    render(<AdminCampaignReviewPanel campaign={campaign({ reviewStatus: "PENDING_REVIEW" })} reviews={[]} onChanged={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /^approve$/i }));

    await waitFor(() => expect(mockedService.reviewCampaign).toHaveBeenCalledWith("c1", "APPROVE", undefined));
  });
});

describe("AdminCampaignReviewPanel: success behavior", () => {
  it("calls onChanged with the updated campaign and clears the comments field", async () => {
    const user = userEvent.setup();
    const onChanged = vi.fn();
    const updated = campaign({ reviewStatus: "APPROVED" });
    mockedService.reviewCampaign.mockResolvedValueOnce({ campaign: updated });
    render(<AdminCampaignReviewPanel campaign={campaign({ reviewStatus: "PENDING_REVIEW" })} reviews={[]} onChanged={onChanged} />);

    const textarea = screen.getByPlaceholderText(/optional comments/i);
    await user.type(textarea, "Looks good");
    await user.click(screen.getByRole("button", { name: /^approve$/i }));

    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(updated));
    await waitFor(() => expect(textarea).toHaveValue(""));
  });

  it("shows a 'Review recorded' success toast", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.reviewCampaign.mockResolvedValueOnce({ campaign: campaign({ reviewStatus: "APPROVED" }) });
    render(<AdminCampaignReviewPanel campaign={campaign({ reviewStatus: "PENDING_REVIEW" })} reviews={[]} onChanged={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /^approve$/i }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Review recorded"));
  });
});

describe("AdminCampaignReviewPanel: critical rule — approving review review never activates the campaign", () => {
  it("approving calls reviewCampaign only; the campaign-activation service (changeStatus) is never invoked", async () => {
    const user = userEvent.setup();
    mockedService.reviewCampaign.mockResolvedValueOnce({
      campaign: campaign({ reviewStatus: "APPROVED", status: "DRAFT" }),
    });
    render(<AdminCampaignReviewPanel campaign={campaign({ reviewStatus: "PENDING_REVIEW", status: "DRAFT" })} reviews={[]} onChanged={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /^approve$/i }));

    await waitFor(() => expect(mockedService.reviewCampaign).toHaveBeenCalledTimes(1));
    expect(mockedService.changeStatus).not.toHaveBeenCalled();
  });

  it("the campaign passed to onChanged after approval keeps its real (non-ACTIVE) status — approval doesn't fabricate activation", async () => {
    const user = userEvent.setup();
    const onChanged = vi.fn();
    // The real backend returns reviewStatus: APPROVED with CampaignStatus
    // untouched — confirmed via admin-campaigns.service.ts's own comment
    // that `changeStatus` "still has to be called separately to actually
    // activate the campaign". This mock reflects that actual contract.
    const approvedButStillDraft = campaign({ reviewStatus: "APPROVED", status: "DRAFT" });
    mockedService.reviewCampaign.mockResolvedValueOnce({ campaign: approvedButStillDraft });
    render(
      <AdminCampaignReviewPanel campaign={campaign({ reviewStatus: "PENDING_REVIEW", status: "DRAFT" })} reviews={[]} onChanged={onChanged} />,
    );

    await user.click(screen.getByRole("button", { name: /^approve$/i }));

    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ status: "DRAFT" })));
    expect(onChanged).not.toHaveBeenCalledWith(expect.objectContaining({ status: "ACTIVE" }));
  });

  it("the panel's own copy tells the admin approval does not activate the campaign, and the panel never renders a CampaignStatus badge itself", () => {
    render(<AdminCampaignReviewPanel campaign={campaign({ reviewStatus: "PENDING_REVIEW", status: "DRAFT" })} reviews={[]} onChanged={vi.fn()} />);

    expect(screen.getByText(/approving does not activate the campaign/i)).toBeInTheDocument();
    // This panel only ever shows the review-status badge ("Pending admin
    // review"), never a campaign-lifecycle-status badge like "Active" or
    // "Draft" — activation display is strictly CampaignLifecycleControls'
    // responsibility, not this panel's.
    expect(screen.queryByText(/^active$/i)).not.toBeInTheDocument();
  });
});

describe("AdminCampaignReviewPanel: failure handling", () => {
  it("shows an error toast, never calls onChanged, and preserves the typed comment", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    const onChanged = vi.fn();
    mockedService.reviewCampaign.mockRejectedValueOnce(new Error("network down"));
    render(<AdminCampaignReviewPanel campaign={campaign({ reviewStatus: "PENDING_REVIEW" })} reviews={[]} onChanged={onChanged} />);

    const textarea = screen.getByPlaceholderText(/optional comments/i);
    await user.type(textarea, "Looks good");
    await user.click(screen.getByRole("button", { name: /^approve$/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't record review", expect.anything()));
    expect(onChanged).not.toHaveBeenCalled();
    // Comments are only cleared on success — a failure leaves the admin's
    // typed note in place rather than silently discarding it.
    expect(textarea).toHaveValue("Looks good");
  });

  it("re-enables the action buttons after a failed decision", async () => {
    const user = userEvent.setup();
    mockedService.reviewCampaign.mockRejectedValueOnce(new Error("network down"));
    render(<AdminCampaignReviewPanel campaign={campaign({ reviewStatus: "PENDING_REVIEW" })} reviews={[]} onChanged={vi.fn()} />);

    const approveButton = screen.getByRole("button", { name: /^approve$/i });
    await user.click(approveButton);

    await waitFor(() => expect(approveButton).not.toBeDisabled());
    expect(screen.getByRole("button", { name: /^reject$/i })).not.toBeDisabled();
  });

  it("the review-status badge and history remain unchanged after a failed decision", async () => {
    const user = userEvent.setup();
    mockedService.reviewCampaign.mockRejectedValueOnce(new Error("network down"));
    render(
      <AdminCampaignReviewPanel
        campaign={campaign({ reviewStatus: "PENDING_REVIEW" })}
        reviews={[review({ decision: "CHANGES_REQUESTED" })]}
        onChanged={vi.fn()}
      />,
    );

    await user.click(screen.getByRole("button", { name: /^reject$/i }));

    await waitFor(() => expect(mockedService.reviewCampaign).toHaveBeenCalledTimes(1));
    expect(screen.getByText("Pending admin review")).toBeInTheDocument();
    expect(screen.getByText(/CHANGES_REQUESTED/)).toBeInTheDocument();
  });
});
