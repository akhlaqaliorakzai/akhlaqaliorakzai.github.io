import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AdminParticipantsPanel } from "./admin-participants-panel";
import { adminCampaignsService } from "@/services/admin-campaigns.service";
import { adminDirectoryService, type AdminCreatorListItem } from "@/services/admin-directory.service";
import type { CampaignParticipant } from "@/types/campaign-management";

vi.mock("@/services/admin-campaigns.service", () => ({
  adminCampaignsService: { listParticipants: vi.fn(), assignParticipant: vi.fn(), removeParticipant: vi.fn() },
}));

vi.mock("@/services/admin-directory.service", () => ({
  adminDirectoryService: { listCreators: vi.fn() },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockedCampaigns = vi.mocked(adminCampaignsService);
const mockedDirectory = vi.mocked(adminDirectoryService);

function participant(overrides: Partial<CampaignParticipant> = {}): CampaignParticipant {
  return {
    id: "p1",
    campaignId: "c1",
    creatorProfileId: "creator-1",
    applicationId: "app-1",
    status: "ACTIVE",
    addedByUserId: "admin-1",
    removedAt: null,
    removedReason: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    campaign: { id: "c1", title: "Summer Launch", slug: "summer-launch", status: "ACTIVE", requiresBrandApproval: false },
    creatorProfile: { id: "creator-1", displayName: "Creator One", countryRegion: "Canada" },
    ...overrides,
  };
}

function creatorListItem(overrides: Partial<AdminCreatorListItem> = {}): AdminCreatorListItem {
  return {
    id: "creator-2",
    displayName: "Creator Two",
    countryRegion: "France",
    user: { email: "creator-two@example.com", isActive: true, createdAt: "2026-01-01T00:00:00.000Z" },
    ...overrides,
  };
}

beforeEach(() => {
  mockedCampaigns.listParticipants.mockReset();
  mockedCampaigns.assignParticipant.mockReset();
  mockedCampaigns.removeParticipant.mockReset();
  mockedDirectory.listCreators.mockReset().mockResolvedValue({ creators: [] });
});

describe("AdminParticipantsPanel: rendering", () => {
  it("renders the creator name, country region, and status badge", async () => {
    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [participant()] });
    render(<AdminParticipantsPanel campaignId="c1" />);

    expect(await screen.findByText("Creator One")).toBeInTheDocument();
    expect(screen.getByText("Canada")).toBeInTheDocument();
    expect(screen.getByText("Participating")).toBeInTheDocument();
    expect(mockedCampaigns.listParticipants).toHaveBeenCalledWith("c1");
  });

  it("shows the empty state when there are no participants", async () => {
    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [] });
    render(<AdminParticipantsPanel campaignId="c1" />);

    expect(await screen.findByText("No participants yet")).toBeInTheDocument();
  });

  it("shows a loading skeleton before the first response resolves", () => {
    mockedCampaigns.listParticipants.mockReturnValueOnce(new Promise(() => {}));
    const { container } = render(<AdminParticipantsPanel campaignId="c1" />);

    expect(screen.queryByText("Creator One")).not.toBeInTheDocument();
    expect(screen.queryByText("No participants yet")).not.toBeInTheDocument();
    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
  });
});

describe("AdminParticipantsPanel: actions match participant status", () => {
  it("shows a Remove button only for an ACTIVE participant", async () => {
    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [participant({ status: "ACTIVE" })] });
    render(<AdminParticipantsPanel campaignId="c1" />);

    await screen.findByText("Creator One");
    expect(screen.getByRole("button", { name: /remove/i })).toBeInTheDocument();
  });

  it("shows no Remove button for a REMOVED participant", async () => {
    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [participant({ status: "REMOVED" })] });
    render(<AdminParticipantsPanel campaignId="c1" />);

    await screen.findByText("Creator One");
    expect(screen.getByText("Removed")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /remove/i })).not.toBeInTheDocument();
  });

  it("shows no Remove button for a COMPLETED participant", async () => {
    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [participant({ status: "COMPLETED" })] });
    render(<AdminParticipantsPanel campaignId="c1" />);

    await screen.findByText("Creator One");
    expect(screen.getByText("Participation complete")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /remove/i })).not.toBeInTheDocument();
  });
});

describe("AdminParticipantsPanel: direct assignment", () => {
  it("only offers creators who are not already an ACTIVE participant", async () => {
    const user = userEvent.setup();
    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [participant({ creatorProfileId: "creator-1", status: "ACTIVE" })] });
    mockedDirectory.listCreators.mockReset().mockResolvedValueOnce({
      creators: [creatorListItem({ id: "creator-1", displayName: "Creator One" }), creatorListItem({ id: "creator-2", displayName: "Creator Two" })],
    });
    render(<AdminParticipantsPanel campaignId="c1" />);
    await screen.findByText("Creator One");

    await user.click(screen.getByRole("combobox"));
    expect(screen.queryByRole("option", { name: /Creator One/ })).not.toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Creator Two/ })).toBeInTheDocument();
  });

  it("re-offers a previously REMOVED participant's creator for assignment again", async () => {
    const user = userEvent.setup();
    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [participant({ creatorProfileId: "creator-1", status: "REMOVED" })] });
    mockedDirectory.listCreators.mockReset().mockResolvedValueOnce({
      creators: [creatorListItem({ id: "creator-1", displayName: "Creator One" })],
    });
    render(<AdminParticipantsPanel campaignId="c1" />);
    await screen.findByText("Removed");

    await user.click(screen.getByRole("combobox"));
    expect(screen.getByRole("option", { name: /Creator One/ })).toBeInTheDocument();
  });

  it("the Assign button is disabled until a creator is selected, then calls assignParticipant with the campaign and creator ids", async () => {
    const user = userEvent.setup();
    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [] });
    mockedDirectory.listCreators.mockReset().mockResolvedValueOnce({ creators: [creatorListItem()] });
    mockedCampaigns.assignParticipant.mockResolvedValueOnce({ participant: participant({ creatorProfileId: "creator-2" }) });
    render(<AdminParticipantsPanel campaignId="c1" />);
    await screen.findByText("No participants yet");

    const assignButton = screen.getByRole("button", { name: /^assign$/i });
    expect(assignButton).toBeDisabled();

    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: /Creator Two/ }));
    expect(assignButton).not.toBeDisabled();

    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [participant({ creatorProfileId: "creator-2" })] });
    await user.click(assignButton);

    await waitFor(() => expect(mockedCampaigns.assignParticipant).toHaveBeenCalledWith("c1", "creator-2"));
  });

  it("a successful assignment clears the selection and refreshes the participant list", async () => {
    const user = userEvent.setup();
    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [] });
    mockedDirectory.listCreators.mockReset().mockResolvedValueOnce({ creators: [creatorListItem()] });
    mockedCampaigns.assignParticipant.mockResolvedValueOnce({ participant: participant({ creatorProfileId: "creator-2" }) });
    render(<AdminParticipantsPanel campaignId="c1" />);
    await screen.findByText("No participants yet");

    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: /Creator Two/ }));

    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [participant({ creatorProfileId: "creator-2" })] });
    await user.click(screen.getByRole("button", { name: /^assign$/i }));

    await waitFor(() => expect(mockedCampaigns.listParticipants).toHaveBeenCalledTimes(2));
    await screen.findByText("Creator One");
    // The Assign button is disabled again, confirming the selection was cleared.
    expect(screen.getByRole("button", { name: /^assign$/i })).toBeDisabled();
  });

  it("a failed assignment shows an error toast and never clears the current participant list", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [participant()] });
    mockedDirectory.listCreators.mockReset().mockResolvedValueOnce({ creators: [creatorListItem()] });
    mockedCampaigns.assignParticipant.mockRejectedValueOnce(new Error("network down"));
    render(<AdminParticipantsPanel campaignId="c1" />);
    await screen.findByText("Creator One");

    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: /Creator Two/ }));
    await user.click(screen.getByRole("button", { name: /^assign$/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't assign creator", expect.anything()));
    expect(screen.getByText("Creator One")).toBeInTheDocument();
    expect(mockedCampaigns.listParticipants).toHaveBeenCalledTimes(1);
  });
});

describe("AdminParticipantsPanel: removal requires confirmation", () => {
  it("clicking Remove opens a confirmation dialog without calling removeParticipant", async () => {
    const user = userEvent.setup();
    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [participant()] });
    render(<AdminParticipantsPanel campaignId="c1" />);
    await screen.findByText("Creator One");

    await user.click(screen.getByRole("button", { name: /remove/i }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Remove this participant?");
    expect(dialog).toHaveTextContent(/Creator One will lose access/);
    expect(mockedCampaigns.removeParticipant).not.toHaveBeenCalled();
  });

  it("canceling the dialog never invokes removeParticipant", async () => {
    const user = userEvent.setup();
    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [participant()] });
    render(<AdminParticipantsPanel campaignId="c1" />);
    await screen.findByText("Creator One");

    await user.click(screen.getByRole("button", { name: /remove/i }));
    await screen.findByRole("dialog");
    await user.click(screen.getByRole("button", { name: /cancel/i }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(mockedCampaigns.removeParticipant).not.toHaveBeenCalled();
  });

  it("confirming removal calls removeParticipant with the participant id and the fixed admin-removal reason", async () => {
    const user = userEvent.setup();
    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [participant()] });
    mockedCampaigns.removeParticipant.mockResolvedValueOnce({ participant: participant({ status: "REMOVED" }) });
    render(<AdminParticipantsPanel campaignId="c1" />);
    await screen.findByText("Creator One");

    await user.click(screen.getByRole("button", { name: /remove/i }));
    const dialog = await screen.findByRole("dialog");
    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [participant({ status: "REMOVED" })] });
    await user.click(within(dialog).getByRole("button", { name: /remove participant/i }));

    await waitFor(() =>
      expect(mockedCampaigns.removeParticipant).toHaveBeenCalledWith("p1", "Removed by admin"),
    );
  });

  it("a successful removal refreshes the list, and the dialog closes", async () => {
    const user = userEvent.setup();
    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [participant()] });
    mockedCampaigns.removeParticipant.mockResolvedValueOnce({ participant: participant({ status: "REMOVED" }) });
    render(<AdminParticipantsPanel campaignId="c1" />);
    await screen.findByText("Creator One");

    await user.click(screen.getByRole("button", { name: /remove/i }));
    const dialog = await screen.findByRole("dialog");
    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [participant({ status: "REMOVED" })] });
    await user.click(within(dialog).getByRole("button", { name: /remove participant/i }));

    await waitFor(() => expect(mockedCampaigns.listParticipants).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText("Removed")).toBeInTheDocument();
  });
});

describe("AdminParticipantsPanel: removal failure handling", () => {
  it("shows an error toast, keeps the dialog open, and never silently removes the participant", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [participant()] });
    mockedCampaigns.removeParticipant.mockRejectedValueOnce(new Error("network down"));
    render(<AdminParticipantsPanel campaignId="c1" />);
    await screen.findByText("Creator One");

    await user.click(screen.getByRole("button", { name: /remove/i }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /remove participant/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't remove participant", expect.anything()));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Creator One")).toBeInTheDocument();
    expect(screen.getByText("Participating")).toBeInTheDocument();
    expect(mockedCampaigns.listParticipants).toHaveBeenCalledTimes(1);
  });

  it("re-enables the confirm/cancel buttons after a failed removal", async () => {
    const user = userEvent.setup();
    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [participant()] });
    mockedCampaigns.removeParticipant.mockRejectedValueOnce(new Error("network down"));
    render(<AdminParticipantsPanel campaignId="c1" />);
    await screen.findByText("Creator One");

    await user.click(screen.getByRole("button", { name: /remove/i }));
    const dialog = await screen.findByRole("dialog");
    const confirmButton = within(dialog).getByRole("button", { name: /remove participant/i });
    await user.click(confirmButton);

    await waitFor(() => expect(confirmButton).not.toBeDisabled());
    expect(within(dialog).getByRole("button", { name: /cancel/i })).not.toBeDisabled();
  });
});

describe("AdminParticipantsPanel: initial load failure — persistent, retryable error", () => {
  it("shows a retry-able error state, not a permanent skeleton, when the initial load fails", async () => {
    mockedCampaigns.listParticipants.mockRejectedValueOnce(new Error("network down"));
    render(<AdminParticipantsPanel campaignId="c1" />);

    expect(await screen.findByText("Couldn't load participants")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("never leaves a stuck skeleton once the failed initial load settles", async () => {
    mockedCampaigns.listParticipants.mockRejectedValueOnce(new Error("network down"));
    const { container } = render(<AdminParticipantsPanel campaignId="c1" />);

    await screen.findByText("Couldn't load participants");
    expect(container.querySelector(".animate-pulse")).not.toBeInTheDocument();
  });

  it("retry re-calls the request and renders the participants on success", async () => {
    const user = userEvent.setup();
    mockedCampaigns.listParticipants.mockRejectedValueOnce(new Error("down"));
    render(<AdminParticipantsPanel campaignId="c1" />);
    await screen.findByText("Couldn't load participants");

    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [participant()] });
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Creator One")).toBeInTheDocument());
    expect(mockedCampaigns.listParticipants).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedCampaigns.listParticipants.mockRejectedValueOnce(new Error("first failure"));
    render(<AdminParticipantsPanel campaignId="c1" />);
    await screen.findByText("Couldn't load participants");

    mockedCampaigns.listParticipants.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedCampaigns.listParticipants).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load participants")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("disables the retry button while a retry is pending, so a duplicate click never issues a second concurrent request", async () => {
    const user = userEvent.setup();
    mockedCampaigns.listParticipants.mockRejectedValueOnce(new Error("down"));
    render(<AdminParticipantsPanel campaignId="c1" />);
    await screen.findByText("Couldn't load participants");

    mockedCampaigns.listParticipants.mockReturnValueOnce(new Promise(() => {}));
    const retryButton = screen.getByRole("button", { name: /retry/i });
    await user.click(retryButton);
    await waitFor(() => expect(retryButton).toBeDisabled());

    await user.click(retryButton);

    expect(mockedCampaigns.listParticipants).toHaveBeenCalledTimes(2);
  });
});

describe("AdminParticipantsPanel: load failure handling", () => {
  it("shows an error toast when the creators list (for assignment) fails to load, without crashing the panel", async () => {
    const { toast } = await import("sonner");
    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [participant()] });
    mockedDirectory.listCreators.mockReset().mockRejectedValueOnce(new Error("network down"));
    render(<AdminParticipantsPanel campaignId="c1" />);

    await screen.findByText("Creator One");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't load creators", expect.anything()));
  });

  it("does not throw an unhandled rejection when the post-action refresh itself fails, and preserves the prior list", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedCampaigns.listParticipants.mockResolvedValueOnce({ participants: [participant()] });
    mockedCampaigns.removeParticipant.mockResolvedValueOnce({ participant: participant({ status: "REMOVED" }) });
    render(<AdminParticipantsPanel campaignId="c1" />);
    await screen.findByText("Creator One");

    await user.click(screen.getByRole("button", { name: /remove/i }));
    const dialog = await screen.findByRole("dialog");
    // The removal itself succeeds, but the resulting refresh() call fails.
    mockedCampaigns.listParticipants.mockRejectedValueOnce(new Error("network down"));
    await user.click(within(dialog).getByRole("button", { name: /remove participant/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't load participants", expect.anything()));
    expect(screen.getByText("Creator One")).toBeInTheDocument();
  });
});
