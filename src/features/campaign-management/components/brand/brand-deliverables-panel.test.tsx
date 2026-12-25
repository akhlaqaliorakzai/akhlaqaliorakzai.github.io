import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Toaster } from "sonner";
import { BrandDeliverablesPanel } from "./brand-deliverables-panel";
import { brandCampaignsService } from "@/services/brand-campaigns.service";
import type { CampaignDeliverable } from "@/types/campaign-management";

vi.mock("@/services/brand-campaigns.service", () => ({
  brandCampaignsService: {
    listDeliverables: vi.fn(),
    createDeliverable: vi.fn(),
  },
}));

const mockedService = vi.mocked(brandCampaignsService);

function deliverable(overrides: Partial<CampaignDeliverable> = {}): CampaignDeliverable {
  return {
    id: "deliverable-1",
    campaignId: "campaign-1",
    title: "Launch post",
    description: "A short promo post.",
    platform: "X",
    instructions: null,
    dueDate: null,
    sortOrder: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function renderPanel(campaignId = "campaign-1", canEdit = true) {
  return render(
    <>
      <BrandDeliverablesPanel campaignId={campaignId} canEdit={canEdit} />
      <Toaster />
    </>,
  );
}

beforeEach(() => {
  mockedService.listDeliverables.mockReset();
  mockedService.createDeliverable.mockReset();
});

describe("BrandDeliverablesPanel: loading", () => {
  it("shows a loading skeleton (not a blank area) before the request resolves", () => {
    mockedService.listDeliverables.mockReturnValueOnce(new Promise(() => {}));
    const { container } = renderPanel();

    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
    expect(screen.queryByText("Launch post")).not.toBeInTheDocument();
  });
});

describe("BrandDeliverablesPanel: successful loading and existing actions (unchanged)", () => {
  it("renders deliverables once the request resolves", async () => {
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [deliverable()] });
    renderPanel();

    expect(await screen.findByText("Launch post")).toBeInTheDocument();
    expect(screen.getByText("A short promo post.")).toBeInTheDocument();
  });

  it("shows the legitimate empty state when there are no deliverables", async () => {
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [] });
    renderPanel();

    expect(await screen.findByText("No deliverables yet")).toBeInTheDocument();
  });

  it("hides the Add deliverable action and shows the explanatory note when canEdit is false", async () => {
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [] });
    renderPanel("campaign-1", false);

    await screen.findByText("No deliverables yet");
    expect(screen.queryByRole("button", { name: /add deliverable/i })).not.toBeInTheDocument();
    expect(screen.getByText(/can't be changed while this campaign is pending review/i)).toBeInTheDocument();
  });

  it("creates a deliverable with the entered fields and refreshes the list", async () => {
    const user = userEvent.setup();
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [] });
    mockedService.createDeliverable.mockResolvedValueOnce({ deliverable: deliverable() });
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [deliverable()] });
    renderPanel();
    await screen.findByText("No deliverables yet");

    await user.click(screen.getByRole("button", { name: /add deliverable/i }));
    await user.type(screen.getByLabelText("Title"), "Launch post");
    await user.click(screen.getByRole("button", { name: /save deliverable/i }));

    await waitFor(() =>
      expect(mockedService.createDeliverable).toHaveBeenCalledWith("campaign-1", expect.objectContaining({ title: "Launch post" })),
    );
    await waitFor(() => expect(mockedService.listDeliverables).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Launch post")).toBeInTheDocument();
  });

  it("shows a toast and leaves the form open when creating a deliverable fails", async () => {
    const user = userEvent.setup();
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [] });
    mockedService.createDeliverable.mockRejectedValueOnce(new Error("network down"));
    renderPanel();
    await screen.findByText("No deliverables yet");

    await user.click(screen.getByRole("button", { name: /add deliverable/i }));
    await user.type(screen.getByLabelText("Title"), "Launch post");
    await user.click(screen.getByRole("button", { name: /save deliverable/i }));

    expect(await screen.findByText(/couldn't add deliverable/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toHaveValue("Launch post");
    expect(mockedService.listDeliverables).toHaveBeenCalledTimes(1);
  });
});

describe("BrandDeliverablesPanel: reliability (initial load error/retry)", () => {
  it("shows a retry-able error state, not a permanent skeleton, when the initial load fails", async () => {
    mockedService.listDeliverables.mockRejectedValueOnce(new Error("network down"));
    renderPanel();

    expect(await screen.findByText("Couldn't load deliverables")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("never leaves a stuck skeleton once the failed initial load settles", async () => {
    mockedService.listDeliverables.mockRejectedValueOnce(new Error("network down"));
    const { container } = renderPanel();

    await screen.findByText("Couldn't load deliverables");
    expect(container.querySelector(".animate-pulse")).not.toBeInTheDocument();
  });

  it("shows a retry-able error state on an HTTP 500", async () => {
    mockedService.listDeliverables.mockRejectedValueOnce(new Error("Internal error"));
    renderPanel();

    expect(await screen.findByText("Couldn't load deliverables")).toBeInTheDocument();
  });

  it("retry re-calls the request and renders the deliverables on success", async () => {
    const user = userEvent.setup();
    mockedService.listDeliverables.mockRejectedValueOnce(new Error("down"));
    renderPanel();
    await screen.findByText("Couldn't load deliverables");

    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [deliverable()] });
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("Launch post")).toBeInTheDocument());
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
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("disables the retry button while a retry is pending, so a duplicate click never issues a second concurrent request", async () => {
    const user = userEvent.setup();
    mockedService.listDeliverables.mockRejectedValueOnce(new Error("down"));
    renderPanel();
    await screen.findByText("Couldn't load deliverables");

    mockedService.listDeliverables.mockReturnValueOnce(new Promise(() => {}));
    const retryButton = screen.getByRole("button", { name: /retry/i });
    await user.click(retryButton);
    await waitFor(() => expect(retryButton).toBeDisabled());

    await user.click(retryButton);

    expect(mockedService.listDeliverables).toHaveBeenCalledTimes(2);
  });
});

describe("BrandDeliverablesPanel: a post-create refresh failure preserves the visible list", () => {
  it("shows a toast (not a full-panel error) and keeps the last-loaded deliverables when the refresh after a successful create fails", async () => {
    const user = userEvent.setup();
    mockedService.listDeliverables.mockResolvedValueOnce({ deliverables: [deliverable()] });
    mockedService.createDeliverable.mockResolvedValueOnce({ deliverable: deliverable({ id: "deliverable-2", title: "Second post" }) });
    mockedService.listDeliverables.mockRejectedValueOnce(new Error("network blip"));
    renderPanel();
    await screen.findByText("Launch post");

    await user.click(screen.getByRole("button", { name: /add deliverable/i }));
    await user.type(screen.getByLabelText("Title"), "Second post");
    await user.click(screen.getByRole("button", { name: /save deliverable/i }));

    await waitFor(() => expect(mockedService.listDeliverables).toHaveBeenCalledTimes(2));
    // The create itself already succeeded — the toast never implies the
    // mutation failed, and the previously-loaded deliverable is still
    // visible rather than being replaced by a full-panel error.
    expect(await screen.findByText("Deliverable added")).toBeInTheDocument();
    expect(await screen.findByText(/couldn't refresh deliverables/i)).toBeInTheDocument();
    expect(screen.getByText("Launch post")).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load deliverables")).not.toBeInTheDocument();
  });
});
