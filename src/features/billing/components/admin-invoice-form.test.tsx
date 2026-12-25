import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AdminInvoiceForm } from "./admin-invoice-form";
import { adminDirectoryService } from "@/services/admin-directory.service";
import { adminCampaignsService } from "@/services/admin-campaigns.service";

/**
 * jsdom's `<input type="date">` only has partial support for simulated
 * keystroke-by-keystroke typing (`@testing-library/user-event`'s `.type()`)
 * — some out-of-range values (e.g. a day of 30 in February) don't reliably
 * land in the underlying React state the way they would in a real browser.
 * Dispatching a real `change` event with the full string set directly is
 * what a real browser does once a date input commits a value, and is what
 * actually exercises the component/schema's own validation logic — which is
 * the thing these tests care about, not jsdom's date-input emulation.
 */
function setDateValue(input: HTMLElement, value: string) {
  fireEvent.change(input, { target: { value } });
}

vi.mock("@/services/admin-directory.service", () => ({
  adminDirectoryService: { listBrands: vi.fn() },
}));
vi.mock("@/services/admin-campaigns.service", () => ({
  adminCampaignsService: { list: vi.fn() },
}));

const mockedDirectory = vi.mocked(adminDirectoryService);
const mockedCampaigns = vi.mocked(adminCampaignsService);

const BRAND = { id: "brand-1", companyName: "Acme Co" };

beforeEach(() => {
  mockedDirectory.listBrands.mockReset().mockResolvedValue({ brands: [BRAND] } as never);
  mockedCampaigns.list.mockReset().mockResolvedValue({ items: [], page: 1, pageSize: 50, total: 0, totalPages: 1 } as never);
});

async function fillRequiredBasics(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("combobox", { name: /brand/i }));
  await user.click(await screen.findByRole("option", { name: "Acme Co" }));
  await user.type(screen.getByLabelText("Total amount"), "100");
}

describe("AdminInvoiceForm: date validation blocks submission", () => {
  // Malformed dates and calendar-impossible dates (e.g. February 30th) are
  // covered at the schema level in invoice-form-schema.test.ts, not here —
  // a real (and jsdom's) `<input type="date">` sanitizes those values to an
  // empty string before they ever reach React state, so there is no way to
  // actually drive the rendered form into that state through user
  // interaction. The scenario below (due before issue) uses two dates that
  // *are* individually valid and reachable through the date picker, so it's
  // tested here at the component level.

  it("blocks submission on a five-digit year (the exact bug report value) — reaches the form via a direct value change", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<AdminInvoiceForm isSubmitting={false} onSubmit={onSubmit} />);

    await fillRequiredBasics(user);
    setDateValue(screen.getByLabelText("Due date"), "20000-02-02");
    await user.click(screen.getByRole("button", { name: /save draft invoice/i }));

    await waitFor(() => expect(screen.getByText(/enter a valid calendar date/i)).toBeInTheDocument());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("blocks submission when the due date precedes the issue date", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<AdminInvoiceForm isSubmitting={false} onSubmit={onSubmit} />);

    await fillRequiredBasics(user);
    setDateValue(screen.getByLabelText("Issue date"),"2026-06-15");
    setDateValue(screen.getByLabelText("Due date"),"2026-01-01");
    await user.click(screen.getByRole("button", { name: /save draft invoice/i }));

    await waitFor(() => expect(screen.getByText(/due date must be on or after the issue date/i)).toBeInTheDocument());
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("AdminInvoiceForm: amount validation blocks submission", () => {
  it("blocks submission with no amount and no line items", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<AdminInvoiceForm isSubmitting={false} onSubmit={onSubmit} />);

    await user.click(screen.getByRole("combobox", { name: /brand/i }));
    await user.click(await screen.findByRole("option", { name: "Acme Co" }));
    await user.click(screen.getByRole("button", { name: /save draft invoice/i }));

    await waitFor(() => expect(screen.getByText(/enter a total amount, or add at least one line item/i)).toBeInTheDocument());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("blocks submission with a zero amount", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<AdminInvoiceForm isSubmitting={false} onSubmit={onSubmit} />);

    await user.click(screen.getByRole("combobox", { name: /brand/i }));
    await user.click(await screen.findByRole("option", { name: "Acme Co" }));
    await user.type(screen.getByLabelText("Total amount"), "0");
    await user.click(screen.getByRole("button", { name: /save draft invoice/i }));

    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("AdminInvoiceForm: corrected fields allow submission", () => {
  it("allows submission once an out-of-order due date is corrected, and preserves the other entered values", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<AdminInvoiceForm isSubmitting={false} onSubmit={onSubmit} />);

    await fillRequiredBasics(user);
    setDateValue(screen.getByLabelText("Issue date"), "2026-06-15");
    setDateValue(screen.getByLabelText("Due date"), "2026-01-01");
    await user.click(screen.getByRole("button", { name: /save draft invoice/i }));
    await waitFor(() => expect(screen.getByText(/due date must be on or after the issue date/i)).toBeInTheDocument());
    expect(onSubmit).not.toHaveBeenCalled();
    // The amount entered before the failed submission is still there.
    expect(screen.getByLabelText("Total amount")).toHaveValue(100);

    setDateValue(screen.getByLabelText("Due date"), "2026-12-31");
    await user.click(screen.getByRole("button", { name: /save draft invoice/i }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/due date must be on or after the issue date/i)).not.toBeInTheDocument();
  });
});

describe("AdminInvoiceForm: valid invoice creation", () => {
  it("submits a flat-amount invoice with the exact expected payload", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<AdminInvoiceForm isSubmitting={false} onSubmit={onSubmit} />);

    await user.click(screen.getByRole("combobox", { name: /brand/i }));
    await user.click(await screen.findByRole("option", { name: "Acme Co" }));
    await user.clear(screen.getByLabelText("Currency"));
    await user.type(screen.getByLabelText("Currency"), "usd");
    setDateValue(screen.getByLabelText("Issue date"),"2026-01-01");
    setDateValue(screen.getByLabelText("Due date"),"2026-01-31");
    await user.type(screen.getByLabelText("Total amount"), "1000.50");
    await user.type(screen.getByLabelText(/description/i), "A perfectly ordinary invoice");
    await user.click(screen.getByRole("button", { name: /save draft invoice/i }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({
      brandId: "brand-1",
      campaignId: null,
      currency: "USD",
      totalAmountCents: 100_050,
      description: "A perfectly ordinary invoice",
      issueDate: "2026-01-01",
      dueDate: "2026-01-31",
      lineItems: undefined,
    });
  });

  it("submits a line-item invoice with a computed total, ignoring the flat-amount field", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<AdminInvoiceForm isSubmitting={false} onSubmit={onSubmit} />);

    await user.click(screen.getByRole("combobox", { name: /brand/i }));
    await user.click(await screen.findByRole("option", { name: "Acme Co" }));
    await user.click(screen.getByRole("button", { name: /add line item/i }));

    await user.type(screen.getByLabelText("Description"), "Sponsored post");
    const qtyInput = screen.getByLabelText("Qty");
    await user.clear(qtyInput);
    await user.type(qtyInput, "2");
    await user.type(screen.getByLabelText("Unit price"), "250");

    await user.click(screen.getByRole("button", { name: /save draft invoice/i }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const payload = onSubmit.mock.calls[0][0];
    expect(payload.totalAmountCents).toBeUndefined();
    expect(payload.lineItems).toEqual([{ description: "Sponsored post", quantity: 2, unitAmountCents: 25_000 }]);
  });
});
