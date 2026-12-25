import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AdminInquiryDetailPage from "./admin-inquiry-detail-page";
import { adminCampaignInquiriesService } from "@/services/admin-campaign-inquiries.service";
import { ApiError } from "@/services/api-client";
import type { AdminCampaignInquiryDetail } from "@/types/campaign-inquiry";

vi.mock("@/services/admin-campaign-inquiries.service", () => ({
  adminCampaignInquiriesService: { list: vi.fn(), get: vi.fn(), updateStatus: vi.fn() },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockedService = vi.mocked(adminCampaignInquiriesService);

function detail(overrides: Partial<AdminCampaignInquiryDetail> = {}): AdminCampaignInquiryDetail {
  return {
    id: "inq-1",
    contactName: "Jordan Lee",
    email: "jordan@example.com",
    companyName: "Nexora Protocol",
    website: "https://nexora.xyz",
    objective: "Grow mainnet liquidity ahead of our token launch",
    budgetRange: "$5,000 – $15,000",
    details: "Need creators covering DeFi and NFT audiences for a two-week push.",
    status: "NEW",
    adminNotes: null,
    reviewedByUserId: null,
    reviewedBy: null,
    reviewedAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
    ...overrides,
  };
}

function renderPage(id = "inq-1") {
  return render(
    <MemoryRouter initialEntries={[`/app/admin/inquiries/${id}`]}>
      <Routes>
        <Route path="/app/admin/inquiries/:id" element={<AdminInquiryDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedService.get.mockReset();
  mockedService.updateStatus.mockReset();
});

describe("AdminInquiryDetailPage: rendering", () => {
  it("renders contact and company information, with the email as a mailto link and the website opening safely in a new tab", async () => {
    mockedService.get.mockResolvedValueOnce({ inquiry: detail() });
    renderPage();

    expect(await screen.findByRole("heading", { name: "Jordan Lee" })).toBeInTheDocument();
    expect(screen.getByText("Nexora Protocol")).toBeInTheDocument();
    const emailLink = screen.getByRole("link", { name: /jordan@example\.com/ });
    expect(emailLink).toHaveAttribute("href", "mailto:jordan@example.com");
    const websiteLink = screen.getByRole("link", { name: /nexora\.xyz/ });
    expect(websiteLink).toHaveAttribute("target", "_blank");
    expect(websiteLink).toHaveAttribute("rel", "noreferrer");
  });

  it("omits the website row when none was provided", async () => {
    mockedService.get.mockResolvedValueOnce({ inquiry: detail({ website: null }) });
    renderPage();

    await screen.findByRole("heading", { name: "Jordan Lee" });
    expect(screen.queryByText("Website")).not.toBeInTheDocument();
  });

  it("omits the budget range row when none was provided", async () => {
    mockedService.get.mockResolvedValueOnce({ inquiry: detail({ budgetRange: null }) });
    renderPage();

    await screen.findByRole("heading", { name: "Jordan Lee" });
    expect(screen.queryByText("Budget range")).not.toBeInTheDocument();
  });

  it("renders the full objective and details text without truncation", async () => {
    const longDetails = "D".repeat(500);
    mockedService.get.mockResolvedValueOnce({ inquiry: detail({ details: longDetails }) });
    renderPage();

    expect(await screen.findByText(longDetails)).toBeInTheDocument();
  });

  it("renders the current status and existing admin notes", async () => {
    mockedService.get.mockResolvedValueOnce({ inquiry: detail({ status: "CONTACTED", adminNotes: "Called yesterday" }) });
    renderPage();

    await screen.findByRole("heading", { name: "Jordan Lee" });
    // "Contacted" legitimately appears twice — the header status badge and
    // the status Select's current value — both are expected.
    expect(screen.getAllByText("Contacted").length).toBeGreaterThan(0);
    expect(screen.getByDisplayValue("Called yesterday")).toBeInTheDocument();
  });

  it("shows a not-found state for an unknown inquiry id, not a broken page", async () => {
    mockedService.get.mockRejectedValueOnce(new ApiError(404, "Inquiry not found."));
    renderPage("does-not-exist");

    expect(await screen.findByText("Inquiry not found")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to inquiries/i })).toBeInTheDocument();
  });

  it("shows a retry-able error state (not the not-found state) for a network failure", async () => {
    mockedService.get.mockRejectedValueOnce(new Error("network down"));
    renderPage();

    expect(await screen.findByText("Couldn't load this inquiry")).toBeInTheDocument();
    expect(screen.queryByText("Inquiry not found")).not.toBeInTheDocument();
  });

  it("retry re-calls the request and renders the inquiry on success", async () => {
    const user = userEvent.setup();
    mockedService.get.mockRejectedValueOnce(new Error("down"));
    renderPage();
    await screen.findByText("Couldn't load this inquiry");

    mockedService.get.mockResolvedValueOnce({ inquiry: detail() });
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByRole("heading", { name: "Jordan Lee" })).toBeInTheDocument());
  });
});

describe("AdminInquiryDetailPage: status and notes updates", () => {
  it("the save button is disabled until something actually changes", async () => {
    mockedService.get.mockResolvedValueOnce({ inquiry: detail() });
    renderPage();
    await screen.findByRole("heading", { name: "Jordan Lee" });

    expect(screen.getByRole("button", { name: /save changes/i })).toBeDisabled();
  });

  it("updates status alone, sending the current notes unchanged", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ inquiry: detail() });
    mockedService.updateStatus.mockResolvedValueOnce({ inquiry: detail({ status: "REVIEWING" }) });
    renderPage();
    await screen.findByRole("heading", { name: "Jordan Lee" });

    await user.click(screen.getByLabelText("Status"));
    await user.click(await screen.findByRole("option", { name: "Reviewing" }));
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() =>
      expect(mockedService.updateStatus).toHaveBeenCalledWith("inq-1", { status: "REVIEWING", adminNotes: undefined }),
    );
  });

  it("adds notes alone, sending the current status unchanged", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ inquiry: detail() });
    mockedService.updateStatus.mockResolvedValueOnce({ inquiry: detail({ adminNotes: "Looks promising" }) });
    renderPage();
    await screen.findByRole("heading", { name: "Jordan Lee" });

    await user.type(screen.getByLabelText("Internal notes"), "Looks promising");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() =>
      expect(mockedService.updateStatus).toHaveBeenCalledWith("inq-1", { status: "NEW", adminNotes: "Looks promising" }),
    );
  });

  it("updates status and notes together in a single request", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ inquiry: detail() });
    mockedService.updateStatus.mockResolvedValueOnce({
      inquiry: detail({ status: "ACCEPTED", adminNotes: "Good fit" }),
    });
    renderPage();
    await screen.findByRole("heading", { name: "Jordan Lee" });

    await user.click(screen.getByLabelText("Status"));
    await user.click(await screen.findByRole("option", { name: "Accepted" }));
    await user.type(screen.getByLabelText("Internal notes"), "Good fit");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() =>
      expect(mockedService.updateStatus).toHaveBeenCalledWith("inq-1", { status: "ACCEPTED", adminNotes: "Good fit" }),
    );
  });

  it("a successful update refreshes the displayed status from the confirmed server response", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ inquiry: detail() });
    mockedService.updateStatus.mockResolvedValueOnce({ inquiry: detail({ status: "DECLINED" }) });
    renderPage();
    await screen.findByRole("heading", { name: "Jordan Lee" });

    await user.click(screen.getByLabelText("Status"));
    await user.click(await screen.findByRole("option", { name: "Declined" }));
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    const { toast } = await import("sonner");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Inquiry updated"));
    expect(screen.getAllByText("Declined").length).toBeGreaterThan(0);
  });

  it("shows a loading state while saving and prevents a duplicate concurrent submission", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ inquiry: detail() });
    mockedService.updateStatus.mockReturnValueOnce(new Promise(() => {}));
    renderPage();
    await screen.findByRole("heading", { name: "Jordan Lee" });

    await user.click(screen.getByLabelText("Status"));
    await user.click(await screen.findByRole("option", { name: "Reviewing" }));
    const saveButton = screen.getByRole("button", { name: /save changes/i });
    await user.click(saveButton);
    await waitFor(() => expect(saveButton).toBeDisabled());

    await user.click(saveButton);

    expect(mockedService.updateStatus).toHaveBeenCalledTimes(1);
  });

  it("a failed update shows an error and preserves the unsaved notes rather than discarding them", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ inquiry: detail() });
    mockedService.updateStatus.mockRejectedValueOnce(new Error("network down"));
    renderPage();
    await screen.findByRole("heading", { name: "Jordan Lee" });

    await user.type(screen.getByLabelText("Internal notes"), "Unsaved draft note");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    const { toast } = await import("sonner");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't update inquiry", expect.anything()));
    expect(screen.getByDisplayValue("Unsaved draft note")).toBeInTheDocument();
  });

  it("re-enables the save button after a failed update", async () => {
    const user = userEvent.setup();
    mockedService.get.mockResolvedValueOnce({ inquiry: detail() });
    mockedService.updateStatus.mockRejectedValueOnce(new Error("network down"));
    renderPage();
    await screen.findByRole("heading", { name: "Jordan Lee" });

    await user.type(screen.getByLabelText("Internal notes"), "note");
    const saveButton = screen.getByRole("button", { name: /save changes/i });
    await user.click(saveButton);

    await waitFor(() => expect(saveButton).not.toBeDisabled());
  });
});
