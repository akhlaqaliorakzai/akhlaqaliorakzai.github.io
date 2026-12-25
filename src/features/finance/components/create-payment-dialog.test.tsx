import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CreatePaymentDialog } from "./create-payment-dialog";
import { adminFinanceService } from "@/services/admin-finance.service";
import { adminDirectoryService } from "@/services/admin-directory.service";
import { ApiError } from "@/services/api-client";

vi.mock("@/services/admin-finance.service", () => ({
  adminFinanceService: { createPayment: vi.fn() },
}));
vi.mock("@/services/admin-directory.service", () => ({
  adminDirectoryService: { listCreators: vi.fn() },
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockedFinance = vi.mocked(adminFinanceService);
const mockedDirectory = vi.mocked(adminDirectoryService);

const CREATOR = {
  id: "11111111-1111-1111-1111-111111111111",
  displayName: "Jordan Lee",
  countryRegion: "US",
  user: { email: "jordan@example.com", isActive: true, createdAt: "2026-01-01T00:00:00.000Z" },
};

async function openAndFillBasics(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: /new payment record/i }));
  await user.click(screen.getByRole("combobox", { name: /creator/i }));
  await user.click(await screen.findByRole("option", { name: /Jordan Lee/i }));
  await user.type(screen.getByLabelText("Amount"), "50");
  await user.type(screen.getByLabelText("Description"), "Test payout for a campaign");
}

beforeEach(() => {
  mockedFinance.createPayment.mockReset();
  mockedDirectory.listCreators.mockReset().mockResolvedValue({ creators: [CREATOR] } as never);
});

describe("CreatePaymentDialog: currency validation", () => {
  it("rejects a non-ISO-4217 currency code and never calls the API", async () => {
    const user = userEvent.setup();
    render(<CreatePaymentDialog onCreated={vi.fn()} />);

    await openAndFillBasics(user);
    await user.clear(screen.getByLabelText("Currency"));
    await user.type(screen.getByLabelText("Currency"), "XYZ");
    await user.click(screen.getByRole("button", { name: /create record/i }));

    await waitFor(() => expect(screen.getByText(/real iso 4217 currency code/i)).toBeInTheDocument());
    expect(mockedFinance.createPayment).not.toHaveBeenCalled();
  });

  it("accepts a real ISO currency typed in lowercase, normalized to uppercase on submit", async () => {
    const user = userEvent.setup();
    mockedFinance.createPayment.mockResolvedValue({ payment: {} } as never);
    render(<CreatePaymentDialog onCreated={vi.fn()} />);

    await openAndFillBasics(user);
    await user.clear(screen.getByLabelText("Currency"));
    await user.type(screen.getByLabelText("Currency"), "eur");
    await user.click(screen.getByRole("button", { name: /create record/i }));

    await waitFor(() => expect(mockedFinance.createPayment).toHaveBeenCalledTimes(1));
    expect(mockedFinance.createPayment).toHaveBeenCalledWith(expect.objectContaining({ currency: "EUR" }));
  });
});

describe("CreatePaymentDialog: required-field validation", () => {
  it("rejects submission with no creator selected", async () => {
    const user = userEvent.setup();
    render(<CreatePaymentDialog onCreated={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /new payment record/i }));
    await user.type(screen.getByLabelText("Amount"), "50");
    await user.type(screen.getByLabelText("Description"), "Test payout for a campaign");
    await user.click(screen.getByRole("button", { name: /create record/i }));

    await waitFor(() => expect(screen.getByText("Select a creator")).toBeInTheDocument());
    expect(mockedFinance.createPayment).not.toHaveBeenCalled();
  });

  it("rejects submission with no amount", async () => {
    const user = userEvent.setup();
    render(<CreatePaymentDialog onCreated={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /new payment record/i }));
    await user.click(screen.getByRole("combobox", { name: /creator/i }));
    await user.click(await screen.findByRole("option", { name: /Jordan Lee/i }));
    await user.type(screen.getByLabelText("Description"), "Test payout for a campaign");
    await user.click(screen.getByRole("button", { name: /create record/i }));

    await waitFor(() => expect(screen.getByText("Enter an amount greater than zero")).toBeInTheDocument());
    expect(mockedFinance.createPayment).not.toHaveBeenCalled();
  });

  it("rejects a zero amount", async () => {
    const user = userEvent.setup();
    render(<CreatePaymentDialog onCreated={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /new payment record/i }));
    await user.click(screen.getByRole("combobox", { name: /creator/i }));
    await user.click(await screen.findByRole("option", { name: /Jordan Lee/i }));
    await user.type(screen.getByLabelText("Amount"), "0");
    await user.type(screen.getByLabelText("Description"), "Test payout for a campaign");
    await user.click(screen.getByRole("button", { name: /create record/i }));

    await waitFor(() => expect(screen.getByText("Enter an amount greater than zero")).toBeInTheDocument());
    expect(mockedFinance.createPayment).not.toHaveBeenCalled();
  });

  it("rejects a description shorter than 3 characters (mirrors the backend's min(3) exactly)", async () => {
    const user = userEvent.setup();
    render(<CreatePaymentDialog onCreated={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /new payment record/i }));
    await user.click(screen.getByRole("combobox", { name: /creator/i }));
    await user.click(await screen.findByRole("option", { name: /Jordan Lee/i }));
    await user.type(screen.getByLabelText("Amount"), "50");
    await user.type(screen.getByLabelText("Description"), "ab");
    await user.click(screen.getByRole("button", { name: /create record/i }));

    await waitFor(() => expect(screen.getByText("Describe what this payment is for")).toBeInTheDocument());
    expect(mockedFinance.createPayment).not.toHaveBeenCalled();
  });
});

describe("CreatePaymentDialog: creator list loading", () => {
  it("fetches the creator list only once the dialog is opened", async () => {
    const user = userEvent.setup();
    render(<CreatePaymentDialog onCreated={vi.fn()} />);

    expect(mockedDirectory.listCreators).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /new payment record/i }));

    await waitFor(() => expect(mockedDirectory.listCreators).toHaveBeenCalledTimes(1));
  });

  it("renders each creator's display name and email as a selectable option", async () => {
    const user = userEvent.setup();
    render(<CreatePaymentDialog onCreated={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /new payment record/i }));
    await user.click(screen.getByRole("combobox", { name: /creator/i }));

    expect(await screen.findByRole("option", { name: "Jordan Lee (jordan@example.com)" })).toBeInTheDocument();
  });
});

describe("CreatePaymentDialog: valid submission", () => {
  it("submits the exact expected payload with the amount converted to cents", async () => {
    const user = userEvent.setup();
    mockedFinance.createPayment.mockResolvedValueOnce({ payment: {} } as never);
    render(<CreatePaymentDialog onCreated={vi.fn()} />);

    await openAndFillBasics(user);
    await user.click(screen.getByRole("button", { name: /create record/i }));

    await waitFor(() =>
      expect(mockedFinance.createPayment).toHaveBeenCalledWith({
        creatorProfileId: "11111111-1111-1111-1111-111111111111",
        amountCents: 5000,
        currency: "USD",
        description: "Test payout for a campaign",
      }),
    );
  });

  it("calls onCreated with the created payment, shows a success toast, closes the dialog, and resets the form", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    const createdPayment = { id: "p1" };
    mockedFinance.createPayment.mockResolvedValueOnce({ payment: createdPayment } as never);
    const onCreated = vi.fn();
    render(<CreatePaymentDialog onCreated={onCreated} />);

    await openAndFillBasics(user);
    await user.click(screen.getByRole("button", { name: /create record/i }));

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(createdPayment));
    expect(toast.success).toHaveBeenCalledWith("Payment record created");
    await waitFor(() => expect(screen.queryByLabelText("Amount")).not.toBeInTheDocument());
  });
});

describe("CreatePaymentDialog: failed submission", () => {
  it("shows an error toast with the server's message, keeps the dialog open, and preserves entered values", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedFinance.createPayment.mockRejectedValueOnce(new ApiError(400, "Selected creator does not exist."));
    render(<CreatePaymentDialog onCreated={vi.fn()} />);

    await openAndFillBasics(user);
    await user.click(screen.getByRole("button", { name: /create record/i }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't create payment", { description: "Selected creator does not exist." }),
    );
    expect(screen.getByLabelText("Amount")).toHaveValue(50);
    expect(screen.getByLabelText("Description")).toHaveValue("Test payout for a campaign");
  });

  it("shows a generic message when the failure is not an ApiError", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedFinance.createPayment.mockRejectedValueOnce(new Error("network down"));
    render(<CreatePaymentDialog onCreated={vi.fn()} />);

    await openAndFillBasics(user);
    await user.click(screen.getByRole("button", { name: /create record/i }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't create payment", { description: "Couldn't create that payment record." }),
    );
  });

  it("re-enables the submit button after a failed submission", async () => {
    const user = userEvent.setup();
    mockedFinance.createPayment.mockRejectedValueOnce(new Error("network down"));
    render(<CreatePaymentDialog onCreated={vi.fn()} />);

    await openAndFillBasics(user);
    const submitButton = screen.getByRole("button", { name: /create record/i });
    await user.click(submitButton);

    await waitFor(() => expect(submitButton).not.toBeDisabled());
  });
});

describe("CreatePaymentDialog: loading/disabled state and duplicate-submission prevention", () => {
  it("disables the submit button and shows a spinner while the request is pending", async () => {
    const user = userEvent.setup();
    mockedFinance.createPayment.mockReturnValueOnce(new Promise(() => {}));
    render(<CreatePaymentDialog onCreated={vi.fn()} />);

    await openAndFillBasics(user);
    const submitButton = screen.getByRole("button", { name: /create record/i });
    await user.click(submitButton);

    await waitFor(() => expect(submitButton).toBeDisabled());
    expect(submitButton.querySelector(".animate-spin")).toBeInTheDocument();
  });

  it("never issues a second create call from a follow-up click while the first is pending", async () => {
    const user = userEvent.setup();
    mockedFinance.createPayment.mockReturnValueOnce(new Promise(() => {}));
    render(<CreatePaymentDialog onCreated={vi.fn()} />);

    await openAndFillBasics(user);
    const submitButton = screen.getByRole("button", { name: /create record/i });
    await user.click(submitButton);
    await waitFor(() => expect(submitButton).toBeDisabled());

    await user.click(submitButton);

    expect(mockedFinance.createPayment).toHaveBeenCalledTimes(1);
  });
});
