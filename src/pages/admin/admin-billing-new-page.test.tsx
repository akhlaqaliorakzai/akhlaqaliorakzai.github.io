import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AdminBillingNewPage from "./admin-billing-new-page";
import { adminBillingService } from "@/services/admin-billing.service";
import { adminDirectoryService } from "@/services/admin-directory.service";
import { adminCampaignsService } from "@/services/admin-campaigns.service";
import { ApiError } from "@/services/api-client";
import type { Invoice } from "@/types/billing";

vi.mock("@/services/admin-billing.service", () => ({
  adminBillingService: { create: vi.fn() },
}));
vi.mock("@/services/admin-directory.service", () => ({
  adminDirectoryService: { listBrands: vi.fn() },
}));
vi.mock("@/services/admin-campaigns.service", () => ({
  adminCampaignsService: { list: vi.fn() },
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockedBilling = vi.mocked(adminBillingService);
const mockedDirectory = vi.mocked(adminDirectoryService);
const mockedCampaigns = vi.mocked(adminCampaignsService);

const BRAND = { id: "brand-1", companyName: "Acme Co" };

function invoiceFixture(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: "inv-1",
    invoiceNumber: "INV-2026-0001",
    brandId: "brand-1",
    campaignId: null,
    currency: "USD",
    totalAmountCents: 100_000,
    description: null,
    status: "DRAFT",
    issueDate: null,
    dueDate: null,
    issuedAt: null,
    voidedAt: null,
    voidReason: null,
    supersedesInvoiceId: null,
    createdByUserId: "admin-1",
    createdAt: "2026-02-01T00:00:00.000Z",
    updatedAt: "2026-02-01T00:00:00.000Z",
    amountPaidCents: 0,
    outstandingCents: 100_000,
    effectiveStatus: "DRAFT",
    ...overrides,
  };
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/app/admin/billing/new"]}>
      <Routes>
        <Route path="/app/admin/billing/new" element={<AdminBillingNewPage />} />
        <Route path="/app/admin/billing/:id" element={<div>Invoice detail page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("combobox", { name: /brand/i }));
  await user.click(await screen.findByRole("option", { name: "Acme Co" }));
  await user.type(screen.getByLabelText("Total amount"), "1000");
  await user.click(screen.getByRole("button", { name: /save draft invoice/i }));
}

beforeEach(() => {
  mockedBilling.create.mockReset();
  mockedDirectory.listBrands.mockReset().mockResolvedValue({ brands: [BRAND] } as never);
  mockedCampaigns.list.mockReset().mockResolvedValue({ items: [], page: 1, pageSize: 50, total: 0, totalPages: 1 } as never);
});

describe("AdminBillingNewPage: successful creation", () => {
  it("calls adminBillingService.create with the form's payload and navigates to the new invoice's detail page", async () => {
    const user = userEvent.setup();
    mockedBilling.create.mockResolvedValueOnce({ invoice: invoiceFixture({ id: "inv-99" }) });
    renderPage();

    await fillAndSubmit(user);

    await waitFor(() =>
      expect(mockedBilling.create).toHaveBeenCalledWith(
        expect.objectContaining({ brandId: "brand-1", totalAmountCents: 100_000 }),
      ),
    );
    await waitFor(() => expect(screen.getByText("Invoice detail page")).toBeInTheDocument());
  });

  it("shows a success toast on creation", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedBilling.create.mockResolvedValueOnce({ invoice: invoiceFixture() });
    renderPage();

    await fillAndSubmit(user);

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Draft invoice created"));
  });
});

describe("AdminBillingNewPage: failed creation", () => {
  it("shows an error toast, stays on the page, and leaves the form's entered values intact", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedBilling.create.mockRejectedValueOnce(new ApiError(400, "Selected brand does not exist."));
    renderPage();

    await fillAndSubmit(user);

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't create invoice", {
        description: "Selected brand does not exist.",
      }),
    );
    expect(screen.queryByText("Invoice detail page")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Total amount")).toHaveValue(1000);
  });

  it("shows a generic message when the failure is not an ApiError", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedBilling.create.mockRejectedValueOnce(new Error("network down"));
    renderPage();

    await fillAndSubmit(user);

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't create invoice", { description: "Something went wrong." }),
    );
  });

  it("re-enables the submit button after a failed creation", async () => {
    const user = userEvent.setup();
    mockedBilling.create.mockRejectedValueOnce(new ApiError(400, "Selected brand does not exist."));
    renderPage();

    await fillAndSubmit(user);
    const submitButton = screen.getByRole("button", { name: /save draft invoice/i });

    await waitFor(() => expect(submitButton).not.toBeDisabled());
  });
});

describe("AdminBillingNewPage: submission in flight", () => {
  it("disables the submit button while the create request is pending", async () => {
    const user = userEvent.setup();
    mockedBilling.create.mockReturnValueOnce(new Promise(() => {}));
    renderPage();

    await user.click(screen.getByRole("combobox", { name: /brand/i }));
    await user.click(await screen.findByRole("option", { name: "Acme Co" }));
    await user.type(screen.getByLabelText("Total amount"), "1000");
    const submitButton = screen.getByRole("button", { name: /save draft invoice/i });
    await user.click(submitButton);

    await waitFor(() => expect(submitButton).toBeDisabled());
  });
});

describe("AdminBillingNewPage: note about where issuing/voiding live", () => {
  it("never renders an 'Issue invoice' or 'Void' action — those only exist on the invoice detail page after creation", async () => {
    mockedBilling.create.mockResolvedValue({ invoice: invoiceFixture() });
    renderPage();

    await screen.findByRole("combobox", { name: /brand/i });
    expect(screen.queryByRole("button", { name: /^issue invoice$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^void$/i })).not.toBeInTheDocument();
  });
});
