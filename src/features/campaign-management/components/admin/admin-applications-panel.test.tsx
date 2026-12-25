import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AdminApplicationsPanel } from "./admin-applications-panel";
import { adminCampaignsService } from "@/services/admin-campaigns.service";
import type { CampaignApplication } from "@/types/campaign-management";
import type { PaginatedResult } from "@/types/campaign-management";

vi.mock("@/services/admin-campaigns.service", () => ({
  adminCampaignsService: { listApplications: vi.fn(), decideApplication: vi.fn() },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockedService = vi.mocked(adminCampaignsService);

function application(overrides: Partial<CampaignApplication> = {}): CampaignApplication {
  return {
    id: "a1",
    campaignId: "c1",
    creatorProfileId: "creator-1",
    status: "PENDING",
    message: "I'd love to join this campaign!",
    reviewedByUserId: null,
    reviewNote: null,
    reviewedAt: null,
    withdrawnAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    campaign: { id: "c1", title: "Summer Launch", slug: "summer-launch", status: "ACTIVE" },
    creatorProfile: { id: "creator-1", displayName: "Creator One", countryRegion: null },
    ...overrides,
  };
}

function resultOf(items: CampaignApplication[]): PaginatedResult<CampaignApplication> {
  return { items, page: 1, pageSize: 50, total: items.length, totalPages: 1 };
}

beforeEach(() => {
  mockedService.listApplications.mockReset();
  mockedService.decideApplication.mockReset();
});

describe("AdminApplicationsPanel: rendering", () => {
  it("renders the creator name, applied date, message, and status badge", async () => {
    mockedService.listApplications.mockResolvedValueOnce(resultOf([application()]));
    render(<AdminApplicationsPanel campaignId="c1" />);

    expect(await screen.findByText("Creator One")).toBeInTheDocument();
    expect(screen.getByText(/Applied/)).toBeInTheDocument();
    expect(screen.getByText(/I'd love to join this campaign!/)).toBeInTheDocument();
    expect(screen.getByText("Pending")).toBeInTheDocument();
    expect(mockedService.listApplications).toHaveBeenCalledWith({ campaignId: "c1", pageSize: 50 });
  });

  it("renders without a message segment when the application has none", async () => {
    mockedService.listApplications.mockResolvedValueOnce(resultOf([application({ message: null })]));
    render(<AdminApplicationsPanel campaignId="c1" />);

    await screen.findByText("Creator One");
    expect(screen.queryByText(/"/)).not.toBeInTheDocument();
  });

  it("shows the empty state when there are no applications", async () => {
    mockedService.listApplications.mockResolvedValueOnce(resultOf([]));
    render(<AdminApplicationsPanel campaignId="c1" />);

    expect(await screen.findByText("No applications yet")).toBeInTheDocument();
  });

  it("shows a loading skeleton before the first response resolves", () => {
    mockedService.listApplications.mockReturnValueOnce(new Promise(() => {}));
    const { container } = render(<AdminApplicationsPanel campaignId="c1" />);

    expect(screen.queryByText("Creator One")).not.toBeInTheDocument();
    expect(screen.queryByText("No applications yet")).not.toBeInTheDocument();
    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
  });
});

describe("AdminApplicationsPanel: actions match application status", () => {
  it("shows Accept and Reject for a PENDING application", async () => {
    mockedService.listApplications.mockResolvedValueOnce(resultOf([application({ status: "PENDING" })]));
    render(<AdminApplicationsPanel campaignId="c1" />);

    await screen.findByText("Creator One");
    expect(screen.getByRole("button", { name: /accept/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /reject/i })).toBeInTheDocument();
  });

  it("shows no actions for an ACCEPTED application", async () => {
    mockedService.listApplications.mockResolvedValueOnce(resultOf([application({ status: "ACCEPTED" })]));
    render(<AdminApplicationsPanel campaignId="c1" />);

    await screen.findByText("Creator One");
    expect(screen.getByText("Accepted")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /accept|reject/i })).not.toBeInTheDocument();
  });

  it("shows no actions for a REJECTED application", async () => {
    mockedService.listApplications.mockResolvedValueOnce(resultOf([application({ status: "REJECTED" })]));
    render(<AdminApplicationsPanel campaignId="c1" />);

    await screen.findByText("Creator One");
    expect(screen.getByText("Rejected")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /accept|reject/i })).not.toBeInTheDocument();
  });

  it("shows no actions for a WITHDRAWN application", async () => {
    mockedService.listApplications.mockResolvedValueOnce(resultOf([application({ status: "WITHDRAWN" })]));
    render(<AdminApplicationsPanel campaignId="c1" />);

    await screen.findByText("Creator One");
    expect(screen.getByText("Withdrawn")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /accept|reject/i })).not.toBeInTheDocument();
  });
});

describe("AdminApplicationsPanel: no confirmation dialog or required input exists for decisions", () => {
  it("Accept calls decideApplication immediately on click, with no confirmation dialog and no reviewNote", async () => {
    const user = userEvent.setup();
    mockedService.listApplications.mockResolvedValueOnce(resultOf([application()]));
    mockedService.decideApplication.mockResolvedValueOnce({ application: application({ status: "ACCEPTED" }) });
    render(<AdminApplicationsPanel campaignId="c1" />);
    await screen.findByText("Creator One");

    mockedService.listApplications.mockResolvedValueOnce(resultOf([application({ status: "ACCEPTED" })]));
    await user.click(screen.getByRole("button", { name: /accept/i }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(mockedService.decideApplication).toHaveBeenCalledWith("a1", "ACCEPTED"));
  });

  it("Reject also calls decideApplication immediately, with no confirmation dialog", async () => {
    const user = userEvent.setup();
    mockedService.listApplications.mockResolvedValueOnce(resultOf([application()]));
    mockedService.decideApplication.mockResolvedValueOnce({ application: application({ status: "REJECTED" }) });
    render(<AdminApplicationsPanel campaignId="c1" />);
    await screen.findByText("Creator One");

    mockedService.listApplications.mockResolvedValueOnce(resultOf([application({ status: "REJECTED" })]));
    await user.click(screen.getByRole("button", { name: /reject/i }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(mockedService.decideApplication).toHaveBeenCalledWith("a1", "REJECTED"));
  });
});

describe("AdminApplicationsPanel: successful decisions refresh the list", () => {
  it("re-fetches applications after Accept succeeds, and the buttons disappear once the status updates", async () => {
    const user = userEvent.setup();
    mockedService.listApplications.mockResolvedValueOnce(resultOf([application()]));
    mockedService.decideApplication.mockResolvedValueOnce({ application: application({ status: "ACCEPTED" }) });
    render(<AdminApplicationsPanel campaignId="c1" />);
    await screen.findByText("Creator One");

    mockedService.listApplications.mockResolvedValueOnce(resultOf([application({ status: "ACCEPTED" })]));
    await user.click(screen.getByRole("button", { name: /accept/i }));

    await waitFor(() => expect(mockedService.listApplications).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("button", { name: /accept/i })).not.toBeInTheDocument());
    expect(screen.getByText("Accepted")).toBeInTheDocument();
  });

  it("shows a success toast appropriate to the decision", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.listApplications.mockResolvedValueOnce(resultOf([application()]));
    mockedService.decideApplication.mockResolvedValueOnce({ application: application({ status: "REJECTED" }) });
    render(<AdminApplicationsPanel campaignId="c1" />);
    await screen.findByText("Creator One");

    mockedService.listApplications.mockResolvedValueOnce(resultOf([application({ status: "REJECTED" })]));
    await user.click(screen.getByRole("button", { name: /reject/i }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Application rejected"));
  });
});

describe("AdminApplicationsPanel: failure handling", () => {
  it("shows an error toast and keeps the application (with its actions) visible when a decision fails", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.listApplications.mockResolvedValueOnce(resultOf([application()]));
    mockedService.decideApplication.mockRejectedValueOnce(new Error("network down"));
    render(<AdminApplicationsPanel campaignId="c1" />);
    await screen.findByText("Creator One");

    await user.click(screen.getByRole("button", { name: /accept/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't decide application", expect.anything()));
    // Never silently removed, and the list was never re-fetched (the
    // catch block doesn't call refresh()).
    expect(screen.getByText("Creator One")).toBeInTheDocument();
    expect(screen.getByText("Pending")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /accept/i })).toBeInTheDocument();
    expect(mockedService.listApplications).toHaveBeenCalledTimes(1);
  });

  it("re-enables the Accept/Reject buttons after a failed decision (not stuck disabled)", async () => {
    const user = userEvent.setup();
    mockedService.listApplications.mockResolvedValueOnce(resultOf([application()]));
    mockedService.decideApplication.mockRejectedValueOnce(new Error("network down"));
    render(<AdminApplicationsPanel campaignId="c1" />);
    await screen.findByText("Creator One");

    const acceptButton = screen.getByRole("button", { name: /accept/i });
    await user.click(acceptButton);

    await waitFor(() => expect(acceptButton).not.toBeDisabled());
    expect(screen.getByRole("button", { name: /reject/i })).not.toBeDisabled();
  });

  it("does not throw an unhandled rejection when the post-decision refresh itself fails, and preserves the prior list", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.listApplications.mockResolvedValueOnce(resultOf([application()]));
    mockedService.decideApplication.mockResolvedValueOnce({ application: application({ status: "ACCEPTED" }) });
    render(<AdminApplicationsPanel campaignId="c1" />);
    await screen.findByText("Creator One");

    // The decision itself succeeds, but the resulting refresh() call fails.
    mockedService.listApplications.mockRejectedValueOnce(new Error("network down"));
    await user.click(screen.getByRole("button", { name: /accept/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't load applications", expect.anything()));
    expect(screen.getByText("Creator One")).toBeInTheDocument();
  });
});

describe("AdminApplicationsPanel: initial load failure — persistent, retryable error", () => {
  it("shows a retry-able error state, not a permanent skeleton, when the initial load fails", async () => {
    mockedService.listApplications.mockRejectedValueOnce(new Error("network down"));
    render(<AdminApplicationsPanel campaignId="c1" />);

    expect(await screen.findByText("Couldn't load applications")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("never leaves a stuck skeleton once the failed initial load settles", async () => {
    mockedService.listApplications.mockRejectedValueOnce(new Error("network down"));
    const { container } = render(<AdminApplicationsPanel campaignId="c1" />);

    await screen.findByText("Couldn't load applications");
    expect(container.querySelector(".animate-pulse")).not.toBeInTheDocument();
  });

  it("retry re-calls the request and renders the applications on success", async () => {
    const user = userEvent.setup();
    mockedService.listApplications.mockRejectedValueOnce(new Error("down"));
    render(<AdminApplicationsPanel campaignId="c1" />);
    await screen.findByText("Couldn't load applications");

    mockedService.listApplications.mockResolvedValueOnce(resultOf([application()]));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Creator One")).toBeInTheDocument());
    expect(mockedService.listApplications).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedService.listApplications.mockRejectedValueOnce(new Error("first failure"));
    render(<AdminApplicationsPanel campaignId="c1" />);
    await screen.findByText("Couldn't load applications");

    mockedService.listApplications.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedService.listApplications).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load applications")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("disables the retry button while a retry is pending, so a duplicate click never issues a second concurrent request", async () => {
    const user = userEvent.setup();
    mockedService.listApplications.mockRejectedValueOnce(new Error("down"));
    render(<AdminApplicationsPanel campaignId="c1" />);
    await screen.findByText("Couldn't load applications");

    mockedService.listApplications.mockReturnValueOnce(new Promise(() => {}));
    const retryButton = screen.getByRole("button", { name: /retry/i });
    await user.click(retryButton);
    await waitFor(() => expect(retryButton).toBeDisabled());

    await user.click(retryButton);

    expect(mockedService.listApplications).toHaveBeenCalledTimes(2);
  });
});
