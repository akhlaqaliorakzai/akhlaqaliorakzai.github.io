import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AdminDeliverablesPanel } from "./admin-deliverables-panel";
import { adminCampaignsService } from "@/services/admin-campaigns.service";
import type { CampaignDeliverable } from "@/types/campaign-management";

vi.mock("@/services/admin-campaigns.service", () => ({
  adminCampaignsService: { listDeliverables: vi.fn(), createDeliverable: vi.fn() },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockedService = vi.mocked(adminCampaignsService);

const CAMPAIGN_ID = "campaign-1";

function deliverable(overrides: Partial<CampaignDeliverable> = {}): CampaignDeliverable {
  return {
    id: "del-1",
    campaignId: CAMPAIGN_ID,
    title: "Post a sponsored video",
    description: "Must mention the campaign hashtag",
    platform: "YOUTUBE",
    instructions: null,
    dueDate: "2026-03-15T00:00:00.000Z",
    sortOrder: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function renderPanel(campaignId = CAMPAIGN_ID) {
  return render(<AdminDeliverablesPanel campaignId={campaignId} />);
}

beforeEach(() => {
  mockedService.listDeliverables.mockReset();
  mockedService.createDeliverable.mockReset();
});

describe("AdminDeliverablesPanel: loading", () => {
  it("shows a skeleton while the initial request is pending", () => {
    mockedService.listDeliverables.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderPanel();

    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
    expect(screen.queryByText("No deliverables yet")).not.toBeInTheDocument();
  });

  it("loads deliverables scoped to the given campaign id", async () => {
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [] });
    renderPanel("campaign-42");

    await screen.findByText("No deliverables yet");
    expect(mockedService.listDeliverables).toHaveBeenCalledWith("campaign-42");
  });
});

describe("AdminDeliverablesPanel: successful rendering", () => {
  it("shows the empty state when the campaign has no deliverables", async () => {
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [] });
    renderPanel();

    expect(await screen.findByText("No deliverables yet")).toBeInTheDocument();
  });

  it("renders a deliverable's title, description, platform, and due date", async () => {
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [deliverable()] });
    renderPanel();

    expect(await screen.findByText("Post a sponsored video")).toBeInTheDocument();
    expect(screen.getByText("Must mention the campaign hashtag")).toBeInTheDocument();
    expect(screen.getByText("YouTube")).toBeInTheDocument();
    expect(screen.getByText(/Due/)).toBeInTheDocument();
  });

  it("omits the description, platform, and due-date lines when those fields are null", async () => {
    mockedService.listDeliverables.mockResolvedValueOnce({
      deliverables: [deliverable({ description: null, platform: null, dueDate: null })],
    });
    renderPanel();

    await screen.findByText("Post a sponsored video");
    expect(screen.queryByText("Must mention the campaign hashtag")).not.toBeInTheDocument();
    expect(screen.queryByText("YouTube")).not.toBeInTheDocument();
    expect(screen.queryByText(/Due/)).not.toBeInTheDocument();
  });

  it("renders multiple deliverables", async () => {
    mockedService.listDeliverables.mockResolvedValueOnce({
      deliverables: [deliverable(), deliverable({ id: "del-2", title: "Post a tweet", platform: "X" })],
    });
    renderPanel();

    expect(await screen.findByText("Post a sponsored video")).toBeInTheDocument();
    expect(screen.getByText("Post a tweet")).toBeInTheDocument();
  });
});

describe("AdminDeliverablesPanel: the 'Add deliverable' form is not status-gated", () => {
  it("is always available regardless of campaign status (the backend enforces no restriction either)", async () => {
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [] });
    renderPanel();

    await screen.findByText("No deliverables yet");
    expect(screen.getByRole("button", { name: /add deliverable/i })).toBeEnabled();
  });

  it("toggles the create form open and closed", async () => {
    const user = userEvent.setup();
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [] });
    renderPanel();
    await screen.findByText("No deliverables yet");

    await user.click(screen.getByRole("button", { name: /add deliverable/i }));
    expect(screen.getByLabelText("Title")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /add deliverable/i }));
    expect(screen.queryByLabelText("Title")).not.toBeInTheDocument();
  });
});

describe("AdminDeliverablesPanel: create-deliverable validation (mirrors the backend's title.min(2) exactly)", () => {
  it("keeps the save button disabled for an empty title", async () => {
    const user = userEvent.setup();
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [] });
    renderPanel();
    await screen.findByText("No deliverables yet");
    await user.click(screen.getByRole("button", { name: /add deliverable/i }));

    expect(screen.getByRole("button", { name: /save deliverable/i })).toBeDisabled();
  });

  it("keeps the save button disabled for a single-character title", async () => {
    const user = userEvent.setup();
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [] });
    renderPanel();
    await screen.findByText("No deliverables yet");
    await user.click(screen.getByRole("button", { name: /add deliverable/i }));
    await user.type(screen.getByLabelText("Title"), "A");

    expect(screen.getByRole("button", { name: /save deliverable/i })).toBeDisabled();
  });

  it("enables the save button once the title reaches 2 characters", async () => {
    const user = userEvent.setup();
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [] });
    renderPanel();
    await screen.findByText("No deliverables yet");
    await user.click(screen.getByRole("button", { name: /add deliverable/i }));
    await user.type(screen.getByLabelText("Title"), "AB");

    expect(screen.getByRole("button", { name: /save deliverable/i })).toBeEnabled();
  });

  it("treats a whitespace-only title as still too short (trimmed before checking length)", async () => {
    const user = userEvent.setup();
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [] });
    renderPanel();
    await screen.findByText("No deliverables yet");
    await user.click(screen.getByRole("button", { name: /add deliverable/i }));
    await user.type(screen.getByLabelText("Title"), "   ");

    expect(screen.getByRole("button", { name: /save deliverable/i })).toBeDisabled();
  });
});

describe("AdminDeliverablesPanel: creating a deliverable", () => {
  it("sends the exact expected payload with description/platform/dueDate omitted or null when left blank", async () => {
    const user = userEvent.setup();
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [] });
    mockedService.createDeliverable.mockResolvedValueOnce({ deliverable: deliverable() });
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [deliverable()] });
    renderPanel();
    await screen.findByText("No deliverables yet");

    await user.click(screen.getByRole("button", { name: /add deliverable/i }));
    await user.type(screen.getByLabelText("Title"), "Post a sponsored video");
    await user.click(screen.getByRole("button", { name: /save deliverable/i }));

    await waitFor(() =>
      expect(mockedService.createDeliverable).toHaveBeenCalledWith(CAMPAIGN_ID, {
        title: "Post a sponsored video",
        description: undefined,
        platform: null,
        dueDate: null,
      }),
    );
  });

  it("sends the description, platform, and due date when filled in", async () => {
    const user = userEvent.setup();
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [] });
    mockedService.createDeliverable.mockResolvedValueOnce({ deliverable: deliverable() });
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [deliverable()] });
    renderPanel();
    await screen.findByText("No deliverables yet");

    await user.click(screen.getByRole("button", { name: /add deliverable/i }));
    await user.type(screen.getByLabelText("Title"), "Post a sponsored video");
    await user.type(screen.getByLabelText("Description"), "Must mention the campaign hashtag");
    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "YouTube" }));
    await user.type(screen.getByLabelText("Due date"), "2026-03-15");
    await user.click(screen.getByRole("button", { name: /save deliverable/i }));

    await waitFor(() =>
      expect(mockedService.createDeliverable).toHaveBeenCalledWith(CAMPAIGN_ID, {
        title: "Post a sponsored video",
        description: "Must mention the campaign hashtag",
        platform: "YOUTUBE",
        dueDate: "2026-03-15",
      }),
    );
  });

  it("shows a success toast, resets and hides the form, and refreshes the list", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [] });
    mockedService.createDeliverable.mockResolvedValueOnce({ deliverable: deliverable() });
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [deliverable()] });
    renderPanel();
    await screen.findByText("No deliverables yet");

    await user.click(screen.getByRole("button", { name: /add deliverable/i }));
    await user.type(screen.getByLabelText("Title"), "Post a sponsored video");
    await user.click(screen.getByRole("button", { name: /save deliverable/i }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Deliverable added"));
    await waitFor(() => expect(screen.queryByLabelText("Title")).not.toBeInTheDocument());
    expect(await screen.findByText("Post a sponsored video")).toBeInTheDocument();
    expect(mockedService.listDeliverables).toHaveBeenCalledTimes(2);
  });

  it("on failure shows an error toast, keeps the form open, and preserves the entered values", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [] });
    mockedService.createDeliverable.mockRejectedValueOnce(new Error("network down"));
    renderPanel();
    await screen.findByText("No deliverables yet");

    await user.click(screen.getByRole("button", { name: /add deliverable/i }));
    await user.type(screen.getByLabelText("Title"), "Post a sponsored video");
    await user.click(screen.getByRole("button", { name: /save deliverable/i }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't add deliverable", { description: "Something went wrong." }),
    );
    expect(screen.getByLabelText("Title")).toHaveValue("Post a sponsored video");
    expect(mockedService.listDeliverables).toHaveBeenCalledTimes(1);
  });

  it("surfaces the server's own ApiError message on failure", async () => {
    const { toast } = await import("sonner");
    const { ApiError } = await import("@/services/api-client");
    const user = userEvent.setup();
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [] });
    mockedService.createDeliverable.mockRejectedValueOnce(new ApiError(404, "Campaign not found."));
    renderPanel();
    await screen.findByText("No deliverables yet");

    await user.click(screen.getByRole("button", { name: /add deliverable/i }));
    await user.type(screen.getByLabelText("Title"), "Post a sponsored video");
    await user.click(screen.getByRole("button", { name: /save deliverable/i }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't add deliverable", { description: "Campaign not found." }),
    );
  });

  it("disables the save button and shows a spinner while the request is pending", async () => {
    const user = userEvent.setup();
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [] });
    mockedService.createDeliverable.mockReturnValueOnce(new Promise(() => {}));
    renderPanel();
    await screen.findByText("No deliverables yet");

    await user.click(screen.getByRole("button", { name: /add deliverable/i }));
    await user.type(screen.getByLabelText("Title"), "Post a sponsored video");
    const saveButton = screen.getByRole("button", { name: /save deliverable/i });
    await user.click(saveButton);

    await waitFor(() => expect(saveButton).toBeDisabled());
    expect(saveButton.querySelector(".animate-spin")).toBeInTheDocument();
  });

  it("never issues a second create call from a follow-up click while the first is still pending", async () => {
    const user = userEvent.setup();
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [] });
    mockedService.createDeliverable.mockReturnValueOnce(new Promise(() => {}));
    renderPanel();
    await screen.findByText("No deliverables yet");

    await user.click(screen.getByRole("button", { name: /add deliverable/i }));
    await user.type(screen.getByLabelText("Title"), "Post a sponsored video");
    const saveButton = screen.getByRole("button", { name: /save deliverable/i });
    await user.click(saveButton);
    await waitFor(() => expect(saveButton).toBeDisabled());

    await user.click(saveButton);

    expect(mockedService.createDeliverable).toHaveBeenCalledTimes(1);
  });

  it("re-enables the save button after a failed submission", async () => {
    const user = userEvent.setup();
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [] });
    mockedService.createDeliverable.mockRejectedValueOnce(new Error("network down"));
    renderPanel();
    await screen.findByText("No deliverables yet");

    await user.click(screen.getByRole("button", { name: /add deliverable/i }));
    await user.type(screen.getByLabelText("Title"), "Post a sponsored video");
    const saveButton = screen.getByRole("button", { name: /save deliverable/i });
    await user.click(saveButton);

    await waitFor(() => expect(saveButton).not.toBeDisabled());
  });
});

describe("AdminDeliverablesPanel: reliability (error/retry)", () => {
  it("shows a retry-able error state (not a stuck skeleton or plain empty list) when the initial load fails", async () => {
    mockedService.listDeliverables.mockRejectedValueOnce(new Error("network down"));
    renderPanel();

    expect(await screen.findByText("Couldn't load deliverables")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText("No deliverables yet")).not.toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("retry re-calls the list request and renders deliverables on success", async () => {
    const user = userEvent.setup();
    mockedService.listDeliverables.mockRejectedValueOnce(new Error("network down"));
    renderPanel();
    await screen.findByText("Couldn't load deliverables");

    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [deliverable()] });
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Post a sponsored video")).toBeInTheDocument());
    expect(mockedService.listDeliverables).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedService.listDeliverables.mockRejectedValueOnce(new Error("first failure"));
    renderPanel();
    await screen.findByText("Couldn't load deliverables");

    mockedService.listDeliverables.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedService.listDeliverables).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load deliverables")).toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });

  it("never leaves a stuck skeleton/spinner once a failed initial load settles", async () => {
    mockedService.listDeliverables.mockRejectedValueOnce(new Error("network down"));
    renderPanel();

    await screen.findByText("Couldn't load deliverables");
    expect(document.querySelector(".animate-pulse")).not.toBeInTheDocument();
    expect(document.querySelector(".animate-spin")).not.toBeInTheDocument();
  });
});

describe("AdminDeliverablesPanel: secondary refresh failure after a successful creation", () => {
  it("shows an inline retry banner and preserves the previously loaded deliverables when the post-create refresh fails", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [deliverable()] });
    mockedService.createDeliverable.mockResolvedValueOnce({ deliverable: deliverable({ id: "del-2" }) });
    renderPanel();
    await screen.findByText("Post a sponsored video");

    mockedService.listDeliverables.mockRejectedValueOnce(new Error("network blip"));
    await user.click(screen.getByRole("button", { name: /add deliverable/i }));
    await user.type(screen.getByLabelText("Title"), "Post a tweet");
    await user.click(screen.getByRole("button", { name: /save deliverable/i }));

    // The creation itself succeeded — its own success toast still fires —
    // and is never reported as failed just because the follow-up refresh was.
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Deliverable added"));
    expect(await screen.findByText(/couldn't refresh deliverables/i)).toBeInTheDocument();
    expect(screen.getByText("Post a sponsored video")).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load deliverables")).not.toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("shows the inline retry banner alongside the empty state when the post-create refresh fails from a previously-empty list", async () => {
    const user = userEvent.setup();
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [] });
    mockedService.createDeliverable.mockResolvedValueOnce({ deliverable: deliverable() });
    renderPanel();
    await screen.findByText("No deliverables yet");

    mockedService.listDeliverables.mockRejectedValueOnce(new Error("network blip"));
    await user.click(screen.getByRole("button", { name: /add deliverable/i }));
    await user.type(screen.getByLabelText("Title"), "Post a sponsored video");
    await user.click(screen.getByRole("button", { name: /save deliverable/i }));

    expect(await screen.findByText(/couldn't refresh deliverables/i)).toBeInTheDocument();
    expect(screen.getByText("No deliverables yet")).toBeInTheDocument();
  });

  it("retrying from the inline banner re-calls the request and clears the banner on success", async () => {
    const user = userEvent.setup();
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [deliverable()] });
    mockedService.createDeliverable.mockResolvedValueOnce({ deliverable: deliverable({ id: "del-2" }) });
    mockedService.listDeliverables.mockRejectedValueOnce(new Error("network blip"));
    renderPanel();
    await screen.findByText("Post a sponsored video");

    await user.click(screen.getByRole("button", { name: /add deliverable/i }));
    await user.type(screen.getByLabelText("Title"), "Post a tweet");
    await user.click(screen.getByRole("button", { name: /save deliverable/i }));
    await screen.findByText(/couldn't refresh deliverables/i);

    mockedService.listDeliverables.mockResolvedValueOnce({
      deliverables: [deliverable(), deliverable({ id: "del-2", title: "Post a tweet", platform: "X" })],
    });
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.queryByText(/couldn't refresh deliverables/i)).not.toBeInTheDocument());
    expect(await screen.findByText("Post a tweet")).toBeInTheDocument();
    expect(mockedService.listDeliverables).toHaveBeenCalledTimes(3);
  });

  it("disables the inline banner's retry button while a retry is pending, preventing a duplicate concurrent request", async () => {
    const user = userEvent.setup();
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [deliverable()] });
    mockedService.createDeliverable.mockResolvedValueOnce({ deliverable: deliverable({ id: "del-2" }) });
    mockedService.listDeliverables.mockRejectedValueOnce(new Error("network blip"));
    renderPanel();
    await screen.findByText("Post a sponsored video");

    await user.click(screen.getByRole("button", { name: /add deliverable/i }));
    await user.type(screen.getByLabelText("Title"), "Post a tweet");
    await user.click(screen.getByRole("button", { name: /save deliverable/i }));
    await screen.findByText(/couldn't refresh deliverables/i);

    mockedService.listDeliverables.mockReturnValueOnce(new Promise(() => {}));
    const retryButton = screen.getByRole("button", { name: /retry/i });
    await user.click(retryButton);
    await waitFor(() => expect(retryButton).toBeDisabled());

    await user.click(retryButton);

    expect(mockedService.listDeliverables).toHaveBeenCalledTimes(3);
  });
});
