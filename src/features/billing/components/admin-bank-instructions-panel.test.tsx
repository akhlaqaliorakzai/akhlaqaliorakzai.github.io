import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AdminBankInstructionsPanel } from "./admin-bank-instructions-panel";
import { adminBillingService } from "@/services/admin-billing.service";
import type { BankInstructions } from "@/types/billing";

vi.mock("@/services/admin-billing.service", () => ({
  adminBillingService: { listBankInstructions: vi.fn(), saveBankInstructions: vi.fn() },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockedService = vi.mocked(adminBillingService);

function bankInstructions(overrides: Partial<BankInstructions> = {}): BankInstructions {
  return {
    id: "bi1",
    currency: "USD",
    bankName: "First National",
    accountTitle: "Creator League Inc",
    accountNumber: "0001112223",
    iban: null,
    swiftBic: null,
    bankCountry: "United States",
    additionalInstructions: null,
    isActive: true,
    updatedByUserId: "admin-1",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

beforeEach(() => {
  mockedService.listBankInstructions.mockReset();
  mockedService.saveBankInstructions.mockReset();
});

async function fillRequiredFields(user: ReturnType<typeof userEvent.setup>, overrides: Partial<Record<string, string>> = {}) {
  const fields: Record<string, string> = {
    currency: "EUR",
    bankCountry: "Germany",
    bankName: "Deutsche Bank",
    accountTitle: "Creator League Inc",
    accountNumber: "9998887776",
    ...overrides,
  };
  if (fields.currency) await user.type(screen.getByLabelText("Currency"), fields.currency);
  if (fields.bankCountry) await user.type(screen.getByLabelText("Bank country"), fields.bankCountry);
  if (fields.bankName) await user.type(screen.getByLabelText("Bank name"), fields.bankName);
  if (fields.accountTitle) await user.type(screen.getByLabelText("Account title"), fields.accountTitle);
  if (fields.accountNumber) await user.type(screen.getByLabelText("Account number"), fields.accountNumber);
}

describe("AdminBankInstructionsPanel: rendering", () => {
  it("renders existing bank instructions with currency, bank name, account title, number, and country", async () => {
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [bankInstructions()] });
    render(<AdminBankInstructionsPanel />);

    expect(await screen.findByText("USD — First National")).toBeInTheDocument();
    expect(screen.getByText("Creator League Inc · 0001112223 · United States")).toBeInTheDocument();
  });

  it("flags an inactive currency's instructions as inactive", async () => {
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [bankInstructions({ isActive: false })] });
    render(<AdminBankInstructionsPanel />);

    expect(await screen.findByText("USD — First National (inactive)")).toBeInTheDocument();
  });

  it("shows the empty state when no instructions are configured", async () => {
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [] });
    render(<AdminBankInstructionsPanel />);

    expect(await screen.findByText("No bank instructions configured")).toBeInTheDocument();
  });
});

describe("AdminBankInstructionsPanel: required-field validation (client-side, mirrors handleSave exactly)", () => {
  it("rejects a currency that is not exactly 3 characters", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [] });
    render(<AdminBankInstructionsPanel />);
    await screen.findByText("No bank instructions configured");

    await user.click(screen.getByRole("button", { name: /add currency/i }));
    await fillRequiredFields(user, { currency: "EU" });
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    expect(toast.error).toHaveBeenCalledWith("Enter a valid 3-letter currency code");
    expect(mockedService.saveBankInstructions).not.toHaveBeenCalled();
  });

  it("rejects an empty currency", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [] });
    render(<AdminBankInstructionsPanel />);
    await screen.findByText("No bank instructions configured");

    await user.click(screen.getByRole("button", { name: /add currency/i }));
    await fillRequiredFields(user, { currency: "" });
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    expect(toast.error).toHaveBeenCalledWith("Enter a valid 3-letter currency code");
    expect(mockedService.saveBankInstructions).not.toHaveBeenCalled();
  });

  it("accepts a 3-character currency even if it isn't alphabetic — the actual check is length-only, not a format/regex check", async () => {
    const user = userEvent.setup();
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [] });
    mockedService.saveBankInstructions.mockResolvedValueOnce({ instructions: bankInstructions({ currency: "123" }) });
    render(<AdminBankInstructionsPanel />);
    await screen.findByText("No bank instructions configured");

    await user.click(screen.getByRole("button", { name: /add currency/i }));
    await fillRequiredFields(user, { currency: "123" });
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [bankInstructions({ currency: "123" })] });
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => expect(mockedService.saveBankInstructions).toHaveBeenCalledWith(expect.objectContaining({ currency: "123" })));
  });

  it("the currency input uppercases on every keystroke, so a lowercase code never reaches the length/content it was typed as", async () => {
    const user = userEvent.setup();
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [] });
    render(<AdminBankInstructionsPanel />);
    await screen.findByText("No bank instructions configured");

    await user.click(screen.getByRole("button", { name: /add currency/i }));
    await user.type(screen.getByLabelText("Currency"), "eur");

    expect(screen.getByLabelText("Currency")).toHaveValue("EUR");
  });

  it("rejects when bankName is missing", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [] });
    render(<AdminBankInstructionsPanel />);
    await screen.findByText("No bank instructions configured");

    await user.click(screen.getByRole("button", { name: /add currency/i }));
    await fillRequiredFields(user, { bankName: "" });
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    expect(toast.error).toHaveBeenCalledWith("Bank name, account title, account number, and country are required");
    expect(mockedService.saveBankInstructions).not.toHaveBeenCalled();
  });

  it("rejects when accountTitle is missing", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [] });
    render(<AdminBankInstructionsPanel />);
    await screen.findByText("No bank instructions configured");

    await user.click(screen.getByRole("button", { name: /add currency/i }));
    await fillRequiredFields(user, { accountTitle: "" });
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    expect(toast.error).toHaveBeenCalledWith("Bank name, account title, account number, and country are required");
    expect(mockedService.saveBankInstructions).not.toHaveBeenCalled();
  });

  it("rejects when accountNumber is missing", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [] });
    render(<AdminBankInstructionsPanel />);
    await screen.findByText("No bank instructions configured");

    await user.click(screen.getByRole("button", { name: /add currency/i }));
    await fillRequiredFields(user, { accountNumber: "" });
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    expect(toast.error).toHaveBeenCalledWith("Bank name, account title, account number, and country are required");
    expect(mockedService.saveBankInstructions).not.toHaveBeenCalled();
  });

  it("rejects when bankCountry is missing", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [] });
    render(<AdminBankInstructionsPanel />);
    await screen.findByText("No bank instructions configured");

    await user.click(screen.getByRole("button", { name: /add currency/i }));
    await fillRequiredFields(user, { bankCountry: "" });
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    expect(toast.error).toHaveBeenCalledWith("Bank name, account title, account number, and country are required");
    expect(mockedService.saveBankInstructions).not.toHaveBeenCalled();
  });

  it("accepts a valid submission with iban, swiftBic, and additionalInstructions left blank (genuinely optional)", async () => {
    const user = userEvent.setup();
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [] });
    mockedService.saveBankInstructions.mockResolvedValueOnce({ instructions: bankInstructions() });
    render(<AdminBankInstructionsPanel />);
    await screen.findByText("No bank instructions configured");

    await user.click(screen.getByRole("button", { name: /add currency/i }));
    await fillRequiredFields(user);
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [bankInstructions()] });
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() =>
      expect(mockedService.saveBankInstructions).toHaveBeenCalledWith(
        expect.objectContaining({ iban: "", swiftBic: "", additionalInstructions: "" }),
      ),
    );
  });
});

describe("AdminBankInstructionsPanel: creation sends the correct payload and refreshes", () => {
  it("sends the full payload with an uppercased currency, then hides the form and refreshes the list", async () => {
    const user = userEvent.setup();
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [] });
    mockedService.saveBankInstructions.mockResolvedValueOnce({ instructions: bankInstructions({ currency: "EUR" }) });
    render(<AdminBankInstructionsPanel />);
    await screen.findByText("No bank instructions configured");

    await user.click(screen.getByRole("button", { name: /add currency/i }));
    await fillRequiredFields(user);
    await user.type(screen.getByLabelText("IBAN (optional)"), "DE1234567890");

    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [bankInstructions({ currency: "EUR" })] });
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() =>
      expect(mockedService.saveBankInstructions).toHaveBeenCalledWith({
        currency: "EUR",
        bankName: "Deutsche Bank",
        accountTitle: "Creator League Inc",
        accountNumber: "9998887776",
        iban: "DE1234567890",
        swiftBic: "",
        bankCountry: "Germany",
        additionalInstructions: "",
        isActive: true,
      }),
    );
    await waitFor(() => expect(screen.queryByRole("button", { name: /^save$/i })).not.toBeInTheDocument());
    expect(mockedService.listBankInstructions).toHaveBeenCalledTimes(2);
  });

  it("shows a success toast on save", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [] });
    mockedService.saveBankInstructions.mockResolvedValueOnce({ instructions: bankInstructions() });
    render(<AdminBankInstructionsPanel />);
    await screen.findByText("No bank instructions configured");

    await user.click(screen.getByRole("button", { name: /add currency/i }));
    await fillRequiredFields(user);
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [bankInstructions()] });
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Bank instructions saved"));
  });
});

describe("AdminBankInstructionsPanel: editing existing instructions", () => {
  it("clicking an existing currency opens the form pre-filled with its current values", async () => {
    const user = userEvent.setup();
    mockedService.listBankInstructions.mockResolvedValueOnce({
      instructions: [bankInstructions({ iban: "US0011223344", swiftBic: "FNBAUS33" })],
    });
    render(<AdminBankInstructionsPanel />);
    await screen.findByText("USD — First National");

    await user.click(screen.getByText("USD — First National"));

    expect(screen.getByLabelText("Currency")).toHaveValue("USD");
    expect(screen.getByLabelText("Bank name")).toHaveValue("First National");
    expect(screen.getByLabelText("Account title")).toHaveValue("Creator League Inc");
    expect(screen.getByLabelText("Account number")).toHaveValue("0001112223");
    expect(screen.getByLabelText("Bank country")).toHaveValue("United States");
    expect(screen.getByLabelText("IBAN (optional)")).toHaveValue("US0011223344");
    expect(screen.getByLabelText("SWIFT / BIC (optional)")).toHaveValue("FNBAUS33");
  });

  it("saving an edit sends the updated field values, preserving the existing isActive value with no UI control to change it", async () => {
    const user = userEvent.setup();
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [bankInstructions({ isActive: false })] });
    mockedService.saveBankInstructions.mockResolvedValueOnce({ instructions: bankInstructions({ bankName: "Second National", isActive: false }) });
    render(<AdminBankInstructionsPanel />);
    await screen.findByText("USD — First National (inactive)");

    await user.click(screen.getByText("USD — First National (inactive)"));
    const bankNameInput = screen.getByLabelText("Bank name");
    await user.clear(bankNameInput);
    await user.type(bankNameInput, "Second National");

    mockedService.listBankInstructions.mockResolvedValueOnce({
      instructions: [bankInstructions({ bankName: "Second National", isActive: false })],
    });
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() =>
      expect(mockedService.saveBankInstructions).toHaveBeenCalledWith(
        expect.objectContaining({ bankName: "Second National", isActive: false }),
      ),
    );
  });

  it("canceling the form discards unsaved edits without calling the service", async () => {
    const user = userEvent.setup();
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [bankInstructions()] });
    render(<AdminBankInstructionsPanel />);
    await screen.findByText("USD — First National");

    await user.click(screen.getByText("USD — First National"));
    await user.click(screen.getByRole("button", { name: /cancel/i }));

    expect(screen.queryByLabelText("Bank name")).not.toBeInTheDocument();
    expect(mockedService.saveBankInstructions).not.toHaveBeenCalled();
  });
});

describe("AdminBankInstructionsPanel: server-side failure handling", () => {
  it("shows an error toast on a server-side rejection and keeps the form open with the entered data intact", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [] });
    mockedService.saveBankInstructions.mockRejectedValueOnce(new Error("network down"));
    render(<AdminBankInstructionsPanel />);
    await screen.findByText("No bank instructions configured");

    await user.click(screen.getByRole("button", { name: /add currency/i }));
    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't save bank instructions", expect.anything()));
    expect(screen.getByLabelText("Bank name")).toHaveValue("Deutsche Bank");
    expect(mockedService.listBankInstructions).toHaveBeenCalledTimes(1);
  });

  it("re-enables the Save button after a failed save", async () => {
    const user = userEvent.setup();
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [] });
    mockedService.saveBankInstructions.mockRejectedValueOnce(new Error("network down"));
    render(<AdminBankInstructionsPanel />);
    await screen.findByText("No bank instructions configured");

    await user.click(screen.getByRole("button", { name: /add currency/i }));
    await fillRequiredFields(user);
    const saveButton = screen.getByRole("button", { name: /^save$/i });
    await user.click(saveButton);

    await waitFor(() => expect(saveButton).not.toBeDisabled());
  });

  it("a failed save never removes or alters the already-displayed list of other currencies", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [bankInstructions()] });
    mockedService.saveBankInstructions.mockRejectedValueOnce(new Error("network down"));
    render(<AdminBankInstructionsPanel />);
    await screen.findByText("USD — First National");

    await user.click(screen.getByRole("button", { name: /add currency/i }));
    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't save bank instructions", expect.anything()));
    expect(screen.getByText("USD — First National")).toBeInTheDocument();
  });
});

describe("AdminBankInstructionsPanel: loading", () => {
  it("shows a loading skeleton (not a blank panel) before the request resolves", () => {
    mockedService.listBankInstructions.mockReturnValueOnce(new Promise(() => {}));
    const { container } = render(<AdminBankInstructionsPanel />);

    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
    expect(screen.queryByText("No bank instructions configured")).not.toBeInTheDocument();
  });
});

describe("AdminBankInstructionsPanel: initial load failure — persistent, retryable error", () => {
  it("shows a retry-able error state, not a permanent blank panel, when the initial load fails", async () => {
    mockedService.listBankInstructions.mockRejectedValueOnce(new Error("network down"));
    render(<AdminBankInstructionsPanel />);

    expect(await screen.findByText("Couldn't load bank instructions")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.queryByText(/network down/i)).not.toBeInTheDocument();
  });

  it("never leaves a stuck skeleton once the failed initial load settles", async () => {
    mockedService.listBankInstructions.mockRejectedValueOnce(new Error("network down"));
    const { container } = render(<AdminBankInstructionsPanel />);

    await screen.findByText("Couldn't load bank instructions");
    expect(container.querySelector(".animate-pulse")).not.toBeInTheDocument();
  });

  it("retry re-calls the request and renders the instructions on success", async () => {
    const user = userEvent.setup();
    mockedService.listBankInstructions.mockRejectedValueOnce(new Error("down"));
    render(<AdminBankInstructionsPanel />);
    await screen.findByText("Couldn't load bank instructions");

    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [bankInstructions()] });
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(screen.getByText("USD — First National")).toBeInTheDocument());
    expect(mockedService.listBankInstructions).toHaveBeenCalledTimes(2);
  });

  it("a second failed retry keeps showing the retry-able error state, never a stuck spinner", async () => {
    const user = userEvent.setup();
    mockedService.listBankInstructions.mockRejectedValueOnce(new Error("first failure"));
    render(<AdminBankInstructionsPanel />);
    await screen.findByText("Couldn't load bank instructions");

    mockedService.listBankInstructions.mockRejectedValueOnce(new Error("second failure"));
    await user.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => expect(mockedService.listBankInstructions).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Couldn't load bank instructions")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("disables the retry button while a retry is pending, so a duplicate click never issues a second concurrent request", async () => {
    const user = userEvent.setup();
    mockedService.listBankInstructions.mockRejectedValueOnce(new Error("down"));
    render(<AdminBankInstructionsPanel />);
    await screen.findByText("Couldn't load bank instructions");

    mockedService.listBankInstructions.mockReturnValueOnce(new Promise(() => {}));
    const retryButton = screen.getByRole("button", { name: /retry/i });
    await user.click(retryButton);
    await waitFor(() => expect(retryButton).toBeDisabled());

    await user.click(retryButton);

    expect(mockedService.listBankInstructions).toHaveBeenCalledTimes(2);
  });
});

describe("AdminBankInstructionsPanel: post-save refresh failure (unchanged toast-based behavior)", () => {
  it("does not throw an unhandled rejection when the post-save refresh itself fails, and preserves the form's success path", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [] });
    mockedService.saveBankInstructions.mockResolvedValueOnce({ instructions: bankInstructions() });
    render(<AdminBankInstructionsPanel />);
    await screen.findByText("No bank instructions configured");

    await user.click(screen.getByRole("button", { name: /add currency/i }));
    await fillRequiredFields(user);
    // The save itself succeeds, but the resulting refresh() call fails.
    mockedService.listBankInstructions.mockRejectedValueOnce(new Error("network down"));
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Bank instructions saved"));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't load bank instructions", expect.anything()));
  });

  it("keeps showing the already-loaded currencies (not a persistent error) when a post-save refresh fails", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedService.listBankInstructions.mockResolvedValueOnce({ instructions: [bankInstructions()] });
    mockedService.saveBankInstructions.mockResolvedValueOnce({ instructions: bankInstructions({ id: "bi2", currency: "EUR" }) });
    render(<AdminBankInstructionsPanel />);
    await screen.findByText("USD — First National");

    await user.click(screen.getByRole("button", { name: /add currency/i }));
    await fillRequiredFields(user);
    mockedService.listBankInstructions.mockRejectedValueOnce(new Error("network down"));
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't load bank instructions", expect.anything()));
    // The originally-loaded currency is still fully visible — the failed
    // background refresh never replaces it with the persistent error state.
    expect(screen.getByText("USD — First National")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /retry/i })).not.toBeInTheDocument();
  });
});
