import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CampaignLifecycleControls } from "./campaign-lifecycle-controls";
import { adminCampaignsService } from "@/services/admin-campaigns.service";
import type { Campaign } from "@/types/campaign-management";

vi.mock("@/services/admin-campaigns.service", () => ({
  adminCampaignsService: { changeStatus: vi.fn() },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockedService = vi.mocked(adminCampaignsService);

function campaign(overrides: Partial<Campaign> = {}): Campaign {
  return {
    id: "c1",
    brandId: "brand-1",
    createdByUserId: "admin-1",
    title: "Summer Launch",
    slug: "summer-launch",
    description: "A campaign",
    objective: "Grow awareness",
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
    ...overrides,
  };
}

beforeEach(() => {
  mockedService.changeStatus.mockReset();
});

describe("CampaignLifecycleControls: available actions per current status", () => {
  it("DRAFT offers Activate and Archive only", () => {
    render(<CampaignLifecycleControls campaign={campaign({ status: "DRAFT" })} onChanged={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Activate" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pause" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark completed" })).not.toBeInTheDocument();
  });

  it("ACTIVE offers Pause, Mark completed, and Archive only", () => {
    render(<CampaignLifecycleControls campaign={campaign({ status: "ACTIVE" })} onChanged={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mark completed" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Activate" })).not.toBeInTheDocument();
  });

  it("PAUSED offers Activate, Mark completed, and Archive only", () => {
    render(<CampaignLifecycleControls campaign={campaign({ status: "PAUSED" })} onChanged={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Activate" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mark completed" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pause" })).not.toBeInTheDocument();
  });

  it("COMPLETED offers Archive only", () => {
    render(<CampaignLifecycleControls campaign={campaign({ status: "COMPLETED" })} onChanged={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Archive" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Activate" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pause" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark completed" })).not.toBeInTheDocument();
  });

  it("ARCHIVED is terminal — renders no action buttons and no dialog trigger at all", () => {
    const { container } = render(<CampaignLifecycleControls campaign={campaign({ status: "ARCHIVED" })} onChanged={vi.fn()} />);

    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("CampaignLifecycleControls: confirmation is required before any mutation", () => {
  it("clicking an action button opens the confirmation dialog without calling the service", async () => {
    const user = userEvent.setup();
    render(<CampaignLifecycleControls campaign={campaign({ status: "ACTIVE" })} onChanged={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Pause" }));

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(mockedService.changeStatus).not.toHaveBeenCalled();
  });

  it("canceling the dialog never invokes the service", async () => {
    const user = userEvent.setup();
    render(<CampaignLifecycleControls campaign={campaign({ status: "ACTIVE" })} onChanged={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Pause" }));
    await screen.findByRole("dialog");
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(mockedService.changeStatus).not.toHaveBeenCalled();
  });

  it("confirming invokes changeStatus with the campaign id and the exact target status", async () => {
    const user = userEvent.setup();
    mockedService.changeStatus.mockResolvedValueOnce({ campaign: campaign({ status: "PAUSED" }) });
    render(<CampaignLifecycleControls campaign={campaign({ status: "ACTIVE" })} onChanged={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Pause" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Pause" }));

    await waitFor(() => expect(mockedService.changeStatus).toHaveBeenCalledWith("c1", "PAUSED"));
  });
});

describe("CampaignLifecycleControls: ARCHIVED is specifically flagged as irreversible", () => {
  it("shows the irreversible warning copy and a destructive confirm action for the Archive transition", async () => {
    const user = userEvent.setup();
    render(<CampaignLifecycleControls campaign={campaign({ status: "ACTIVE" })} onChanged={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Archive" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/can't be reactivated/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/this cannot be undone/i)).toBeInTheDocument();
  });

  it("every other (non-Archive) transition shows generic from→to copy, not the irreversible warning", async () => {
    const user = userEvent.setup();
    render(<CampaignLifecycleControls campaign={campaign({ status: "ACTIVE" })} onChanged={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Mark completed" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/change the campaign's status from ACTIVE to COMPLETED/i)).toBeInTheDocument();
    expect(within(dialog).queryByText(/cannot be undone/i)).not.toBeInTheDocument();
  });

  it("confirming Archive calls changeStatus with ARCHIVED", async () => {
    const user = userEvent.setup();
    mockedService.changeStatus.mockResolvedValueOnce({ campaign: campaign({ status: "ARCHIVED" }) });
    render(<CampaignLifecycleControls campaign={campaign({ status: "COMPLETED" })} onChanged={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Archive" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Archive" }));

    await waitFor(() => expect(mockedService.changeStatus).toHaveBeenCalledWith("c1", "ARCHIVED"));
  });
});

describe("CampaignLifecycleControls: success behavior", () => {
  it("calls onChanged with the updated campaign returned by the service, and closes the dialog", async () => {
    const user = userEvent.setup();
    const onChanged = vi.fn();
    const updated = campaign({ status: "PAUSED" });
    mockedService.changeStatus.mockResolvedValueOnce({ campaign: updated });
    render(<CampaignLifecycleControls campaign={campaign({ status: "ACTIVE" })} onChanged={onChanged} />);

    await user.click(screen.getByRole("button", { name: "Pause" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Pause" }));

    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(updated));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("shows a success toast naming the new status", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.changeStatus.mockResolvedValueOnce({ campaign: campaign({ status: "PAUSED" }) });
    render(<CampaignLifecycleControls campaign={campaign({ status: "ACTIVE" })} onChanged={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Pause" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Pause" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Campaign moved to PAUSED"));
  });
});

describe("CampaignLifecycleControls: failure handling", () => {
  it("shows an error toast, never calls onChanged, and keeps the dialog open rather than leaving an inconsistent state", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    const onChanged = vi.fn();
    mockedService.changeStatus.mockRejectedValueOnce(new Error("network down"));
    render(<CampaignLifecycleControls campaign={campaign({ status: "ACTIVE" })} onChanged={onChanged} />);

    await user.click(screen.getByRole("button", { name: "Pause" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Pause" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't change campaign status", expect.anything()));
    expect(onChanged).not.toHaveBeenCalled();
    // The dialog is still open — the admin can see the failure and retry or cancel,
    // rather than the component silently closing as if nothing happened.
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("re-enables the confirm button after a failed attempt (not stuck in a submitting state)", async () => {
    const user = userEvent.setup();
    mockedService.changeStatus.mockRejectedValueOnce(new Error("network down"));
    render(<CampaignLifecycleControls campaign={campaign({ status: "ACTIVE" })} onChanged={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Pause" }));
    const dialog = await screen.findByRole("dialog");
    const confirmButton = within(dialog).getByRole("button", { name: "Pause" });
    await user.click(confirmButton);

    await waitFor(() => expect(confirmButton).not.toBeDisabled());
    expect(within(dialog).getByRole("button", { name: "Cancel" })).not.toBeDisabled();
  });

  it("a failed attempt can be retried and succeeds on the second confirmation", async () => {
    const user = userEvent.setup();
    const onChanged = vi.fn();
    mockedService.changeStatus.mockRejectedValueOnce(new Error("network down"));
    render(<CampaignLifecycleControls campaign={campaign({ status: "ACTIVE" })} onChanged={onChanged} />);

    await user.click(screen.getByRole("button", { name: "Pause" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Pause" }));
    await waitFor(() => expect(mockedService.changeStatus).toHaveBeenCalledTimes(1));

    mockedService.changeStatus.mockResolvedValueOnce({ campaign: campaign({ status: "PAUSED" }) });
    await user.click(within(dialog).getByRole("button", { name: "Pause" }));

    await waitFor(() => expect(mockedService.changeStatus).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(campaign({ status: "PAUSED" })));
  });
});
