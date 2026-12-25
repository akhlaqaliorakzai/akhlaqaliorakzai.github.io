import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { CreatorDeliverableCard } from "./creator-deliverable-card";
import type { CampaignDeliverable, Submission, SubmissionReview, SubmissionVersion } from "@/types/campaign-management";

vi.mock("@/services/creator-campaigns.service", () => ({
  creatorCampaignsService: { submit: vi.fn() },
}));

function deliverable(overrides: Partial<CampaignDeliverable> = {}): CampaignDeliverable {
  return {
    id: "deliverable-1",
    campaignId: "campaign-1",
    title: "Post a thread",
    description: "A short thread about the launch.",
    platform: "X",
    instructions: null,
    dueDate: null,
    sortOrder: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function version(overrides: Partial<SubmissionVersion> = {}): SubmissionVersion {
  return {
    id: "version-1",
    submissionId: "submission-1",
    versionNumber: 1,
    postUrl: "https://x.com/post/1",
    platform: "X",
    caption: null,
    notes: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function review(overrides: Partial<SubmissionReview> = {}): SubmissionReview {
  return {
    id: "review-1",
    submissionId: "submission-1",
    reviewerUserId: "admin-1",
    reviewerRole: "ADMIN",
    decision: "CHANGES_REQUESTED",
    comments: "Please fix the caption.",
    previousStatus: "SUBMITTED",
    newStatus: "CHANGES_REQUESTED",
    createdAt: "2026-01-02T00:00:00.000Z",
    ...overrides,
  };
}

function submission(overrides: Partial<Submission> = {}): Submission {
  return {
    id: "submission-1",
    campaignId: "campaign-1",
    participantId: "participant-1",
    deliverableId: "deliverable-1",
    status: "CHANGES_REQUESTED",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
    versions: [version()],
    reviews: [],
    deliverable: { id: "deliverable-1", title: "Post a thread", platform: "X", dueDate: null },
    participant: { id: "participant-1", creatorProfileId: "creator-1" },
    campaign: { id: "campaign-1", title: "Launch Campaign", slug: "launch", requiresBrandApproval: false, brandId: "brand-1" },
    ...overrides,
  };
}

describe("CreatorDeliverableCard: instructions", () => {
  it("renders deliverable instructions when present", () => {
    render(
      <CreatorDeliverableCard
        campaignId="campaign-1"
        deliverable={deliverable({ instructions: "Mention the discount code in the first 10 seconds." })}
        onSubmitted={vi.fn()}
      />,
    );
    expect(screen.getByText(/Mention the discount code in the first 10 seconds\./)).toBeInTheDocument();
  });

  it("renders nothing extra when the deliverable has no instructions", () => {
    render(<CreatorDeliverableCard campaignId="campaign-1" deliverable={deliverable({ instructions: null })} onSubmitted={vi.fn()} />);
    expect(screen.queryByText(/Instructions:/)).not.toBeInTheDocument();
  });
});

describe("CreatorDeliverableCard: submission version history", () => {
  it("shows only the current version, with no 'Previous versions' section, when there's just one version", () => {
    const sub = submission({ versions: [version({ versionNumber: 1 })] });
    render(<CreatorDeliverableCard campaignId="campaign-1" deliverable={deliverable()} submission={sub} onSubmitted={vi.fn()} />);

    expect(screen.getByText("View your submitted post")).toBeInTheDocument();
    expect(screen.queryByText("Previous versions")).not.toBeInTheDocument();
  });

  it("shows the current version plus every previous version, each linking to its own post", () => {
    const sub = submission({
      versions: [
        version({ id: "v2", versionNumber: 2, postUrl: "https://x.com/post/2-fixed", caption: "Fixed caption" }),
        version({ id: "v1", versionNumber: 1, postUrl: "https://x.com/post/1", caption: "Original caption" }),
      ],
    });
    render(<CreatorDeliverableCard campaignId="campaign-1" deliverable={deliverable()} submission={sub} onSubmitted={vi.fn()} />);

    expect(screen.getByText("Current (version 2)")).toBeInTheDocument();
    expect(screen.getByText("Previous versions")).toBeInTheDocument();
    expect(screen.getByText("Version 1")).toBeInTheDocument();
    expect(screen.getByText('"Original caption"')).toBeInTheDocument();
    expect(screen.getByText('"Fixed caption"')).toBeInTheDocument();

    const links = screen.getAllByRole("link");
    expect(links.find((l) => l.getAttribute("href") === "https://x.com/post/2-fixed")).toBeTruthy();
    expect(links.find((l) => l.getAttribute("href") === "https://x.com/post/1")).toBeTruthy();
  });
});

describe("CreatorDeliverableCard: review feedback shown separately from version history", () => {
  it("renders review feedback as its own list, never paired to a specific version", () => {
    const sub = submission({
      versions: [
        version({ id: "v2", versionNumber: 2, postUrl: "https://x.com/post/2" }),
        version({ id: "v1", versionNumber: 1, postUrl: "https://x.com/post/1" }),
      ],
      reviews: [
        review({ id: "r1", reviewerRole: "ADMIN", comments: "Please fix the caption." }),
        review({ id: "r2", reviewerRole: "BRAND", comments: "Looks great now." }),
      ],
    });
    render(<CreatorDeliverableCard campaignId="campaign-1" deliverable={deliverable()} submission={sub} onSubmitted={vi.fn()} />);

    expect(screen.getByText("Feedback")).toBeInTheDocument();
    expect(screen.getByText(/Please fix the caption\./)).toBeInTheDocument();
    expect(screen.getByText(/Looks great now\./)).toBeInTheDocument();
    // Both sections render, independently — no attempt to attach a review to "version 1" or "version 2".
    expect(screen.getByText("Previous versions")).toBeInTheDocument();
  });
});
