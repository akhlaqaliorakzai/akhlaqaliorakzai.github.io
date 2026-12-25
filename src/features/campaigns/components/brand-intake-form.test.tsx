import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BrandIntakeForm } from "./brand-intake-form";
import { campaignIntakeService } from "@/services/campaign-intake.service";
import { ApiError } from "@/services/api-client";

vi.mock("@/services/campaign-intake.service", () => ({
  campaignIntakeService: { submit: vi.fn() },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockedService = vi.mocked(campaignIntakeService);

beforeEach(() => {
  mockedService.submit.mockReset();
});

async function fillRequiredFields(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Name"), "Jordan Lee");
  await user.type(screen.getByLabelText("Email"), "jordan@example.com");
  await user.type(screen.getByLabelText("Company or project name"), "Nexora Protocol");
  await user.type(screen.getByLabelText("Campaign objective"), "Grow mainnet liquidity ahead of launch");
  await user.type(screen.getByLabelText("Description and requirements"), "Need creators covering DeFi and NFT audiences");
}

describe("BrandIntakeForm: real submission", () => {
  it("submits only the required fields, with website and budgetRange omitted when left blank", async () => {
    const user = userEvent.setup();
    mockedService.submit.mockResolvedValueOnce({ inquiry: { id: "inq-1", createdAt: "2026-01-01T00:00:00.000Z" } });
    const onSuccess = vi.fn();
    render(<BrandIntakeForm onSuccess={onSuccess} />);

    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: /send request/i }));

    await waitFor(() =>
      expect(mockedService.submit).toHaveBeenCalledWith({
        contactName: "Jordan Lee",
        email: "jordan@example.com",
        companyName: "Nexora Protocol",
        website: undefined,
        objective: "Grow mainnet liquidity ahead of launch",
        budgetRange: undefined,
        details: "Need creators covering DeFi and NFT audiences",
        honeypot: "",
      }),
    );
  });

  it("submits the optional website and budgetRange when provided, using one of the existing predefined choices", async () => {
    const user = userEvent.setup();
    mockedService.submit.mockResolvedValueOnce({ inquiry: { id: "inq-1", createdAt: "2026-01-01T00:00:00.000Z" } });
    render(<BrandIntakeForm onSuccess={vi.fn()} />);

    await fillRequiredFields(user);
    await user.type(screen.getByLabelText(/Website or social link/), "https://nexora.xyz");
    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "$5,000 – $15,000" }));
    await user.click(screen.getByRole("button", { name: /send request/i }));

    await waitFor(() =>
      expect(mockedService.submit).toHaveBeenCalledWith(
        expect.objectContaining({ website: "https://nexora.xyz", budgetRange: "$5,000 – $15,000" }),
      ),
    );
  });

  it("calls onSuccess with the real, server-confirmed inquiry id — never a fabricated one", async () => {
    const user = userEvent.setup();
    mockedService.submit.mockResolvedValueOnce({ inquiry: { id: "real-server-id", createdAt: "2026-01-01T00:00:00.000Z" } });
    const onSuccess = vi.fn();
    render(<BrandIntakeForm onSuccess={onSuccess} />);

    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: /send request/i }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith("real-server-id"));
  });

  it("never calls onSuccess, and shows an error, if the server response is missing the inquiry id", async () => {
    const user = userEvent.setup();
    // @ts-expect-error — deliberately malformed to verify the component never fabricates a reference.
    mockedService.submit.mockResolvedValueOnce({ inquiry: {} });
    const onSuccess = vi.fn();
    render(<BrandIntakeForm onSuccess={onSuccess} />);

    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: /send request/i }));

    const { toast } = await import("sonner");
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("includes the honeypot field, visually hidden and never keyboard-focusable", async () => {
    render(<BrandIntakeForm onSuccess={vi.fn()} />);

    const honeypot = screen.getByLabelText("Phone number", { exact: true });
    expect(honeypot).toHaveAttribute("tabindex", "-1");
    expect(honeypot).toHaveAttribute("autocomplete", "off");
    // aria-hidden is set on the wrapping container, not the input itself —
    // the whole decoy block (label + input) is removed from the
    // accessibility tree, not just visually hidden.
    expect(honeypot.closest("[aria-hidden='true']")).not.toBeNull();
  });

  it("the disclosure communicates storage and review without promising a response timeframe or account/campaign creation", () => {
    render(<BrandIntakeForm onSuccess={vi.fn()} />);

    expect(screen.getByText(/stored for.*review by authorized admins/i)).toBeInTheDocument();
    expect(screen.getByText(/does not create a brand account or campaign/i)).toBeInTheDocument();
    expect(screen.queryByText(/business days?/i)).not.toBeInTheDocument();
  });
});

describe("BrandIntakeForm: validation", () => {
  it("keeps the submit button disabled behavior correct — required fields block submission client-side", async () => {
    const user = userEvent.setup();
    render(<BrandIntakeForm onSuccess={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /send request/i }));

    expect(await screen.findByText("Enter your name")).toBeInTheDocument();
    expect(mockedService.submit).not.toHaveBeenCalled();
  });

  it("website is optional — a valid submission with no website succeeds", async () => {
    const user = userEvent.setup();
    mockedService.submit.mockResolvedValueOnce({ inquiry: { id: "inq-1", createdAt: "2026-01-01T00:00:00.000Z" } });
    render(<BrandIntakeForm onSuccess={vi.fn()} />);

    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: /send request/i }));

    await waitFor(() => expect(mockedService.submit).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/Enter a valid website/)).not.toBeInTheDocument();
  });

  it("rejects an invalid website when one is actually typed", async () => {
    const user = userEvent.setup();
    render(<BrandIntakeForm onSuccess={vi.fn()} />);

    await fillRequiredFields(user);
    await user.type(screen.getByLabelText(/Website or social link/), "not a url");
    await user.click(screen.getByRole("button", { name: /send request/i }));

    expect(await screen.findByText("Enter a valid website or social link")).toBeInTheDocument();
    expect(mockedService.submit).not.toHaveBeenCalled();
  });
});

describe("BrandIntakeForm: server-side failure handling", () => {
  it("maps backend field-level validation issues back onto the form", async () => {
    const user = userEvent.setup();
    mockedService.submit.mockRejectedValueOnce(
      new ApiError(400, "Invalid request.", [{ path: "email", message: "Enter a valid email address" }]),
    );
    render(<BrandIntakeForm onSuccess={vi.fn()} />);

    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: /send request/i }));

    expect(await screen.findByText("Enter a valid email address")).toBeInTheDocument();
  });

  it("shows a clear rate-limit message on HTTP 429, never a success state", async () => {
    const user = userEvent.setup();
    mockedService.submit.mockRejectedValueOnce(new ApiError(429, "Too many submissions. Please try again later."));
    const onSuccess = vi.fn();
    render(<BrandIntakeForm onSuccess={onSuccess} />);

    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: /send request/i }));

    const { toast } = await import("sonner");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Too many submissions", expect.anything()));
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("shows an honest, unconfirmed-submission message for a network-level failure, distinct from a server-rejected one", async () => {
    const user = userEvent.setup();
    mockedService.submit.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const onSuccess = vi.fn();
    render(<BrandIntakeForm onSuccess={onSuccess} />);

    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: /send request/i }));

    const { toast } = await import("sonner");
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't confirm your submission", expect.anything()),
    );
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("preserves entered values after a failed submission — the form is never cleared", async () => {
    const user = userEvent.setup();
    mockedService.submit.mockRejectedValueOnce(new Error("network down"));
    render(<BrandIntakeForm onSuccess={vi.fn()} />);

    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: /send request/i }));

    await waitFor(() => expect(mockedService.submit).toHaveBeenCalledTimes(1));
    expect(screen.getByLabelText("Name")).toHaveValue("Jordan Lee");
    expect(screen.getByLabelText("Email")).toHaveValue("jordan@example.com");
  });

  it("allows a retry after a failed submission", async () => {
    const user = userEvent.setup();
    mockedService.submit.mockRejectedValueOnce(new Error("network down"));
    mockedService.submit.mockResolvedValueOnce({ inquiry: { id: "inq-retry", createdAt: "2026-01-01T00:00:00.000Z" } });
    const onSuccess = vi.fn();
    render(<BrandIntakeForm onSuccess={onSuccess} />);

    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: /send request/i }));
    await waitFor(() => expect(mockedService.submit).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole("button", { name: /send request/i }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith("inq-retry"));
    expect(mockedService.submit).toHaveBeenCalledTimes(2);
  });

  it("re-enables the submit button after a failure", async () => {
    const user = userEvent.setup();
    mockedService.submit.mockRejectedValueOnce(new Error("network down"));
    render(<BrandIntakeForm onSuccess={vi.fn()} />);

    await fillRequiredFields(user);
    const submitButton = screen.getByRole("button", { name: /send request/i });
    await user.click(submitButton);

    await waitFor(() => expect(submitButton).not.toBeDisabled());
  });
});

describe("BrandIntakeForm: accessible error association (A-2/A-3)", () => {
  it("marks every required field aria-required, and leaves optional fields without it", async () => {
    render(<BrandIntakeForm onSuccess={vi.fn()} />);

    for (const label of ["Name", "Email", "Company or project name", "Campaign objective", "Description and requirements"]) {
      expect(screen.getByLabelText(label)).toHaveAttribute("aria-required", "true");
    }
    expect(screen.getByLabelText(/Website or social link/)).not.toHaveAttribute("aria-required");
  });

  it("links an invalid field to its error message via aria-describedby and sets aria-invalid", async () => {
    const user = userEvent.setup();
    render(<BrandIntakeForm onSuccess={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /send request/i }));

    const nameField = screen.getByLabelText("Name");
    expect(nameField).toHaveAttribute("aria-invalid", "true");
    const describedBy = nameField.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy!)).toHaveTextContent("Enter your name");
  });
});

describe("BrandIntakeForm: F-2 — focus moves to the first server-rejected field", () => {
  it("focuses the single field the server reported as invalid", async () => {
    const user = userEvent.setup();
    mockedService.submit.mockRejectedValueOnce(
      new ApiError(400, "Invalid request.", [{ path: "email", message: "Enter a valid email address" }]),
    );
    render(<BrandIntakeForm onSuccess={vi.fn()} />);

    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: /send request/i }));

    await screen.findByText("Enter a valid email address");
    expect(document.activeElement).toBe(screen.getByLabelText("Email"));
  });

  it("focuses the first field in form order when the server rejects multiple fields out of order", async () => {
    const user = userEvent.setup();
    mockedService.submit.mockRejectedValueOnce(
      new ApiError(400, "Invalid request.", [
        { path: "objective", message: "Describe your campaign objective" },
        { path: "contactName", message: "Enter your name" },
      ]),
    );
    render(<BrandIntakeForm onSuccess={vi.fn()} />);

    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: /send request/i }));

    await screen.findByText("Describe your campaign objective");
    // contactName comes before objective in the form, despite the server
    // listing objective's issue first.
    expect(document.activeElement).toBe(screen.getByLabelText("Name"));
    // Entered values are untouched by the focus call.
    expect(screen.getByLabelText("Email")).toHaveValue("jordan@example.com");
  });

  it("never focuses the hidden honeypot field, even if a stray issue named it", async () => {
    const user = userEvent.setup();
    mockedService.submit.mockRejectedValueOnce(
      new ApiError(400, "Invalid request.", [
        // The real backend never reports this, but the focus logic should
        // be defensively correct regardless: `honeypot` isn't in
        // FIELD_NAMES, so this issue is silently dropped, not focused.
        { path: "honeypot", message: "unexpected" },
        { path: "email", message: "Enter a valid email address" },
      ]),
    );
    render(<BrandIntakeForm onSuccess={vi.fn()} />);

    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: /send request/i }));

    await screen.findByText("Enter a valid email address");
    expect(document.activeElement).toBe(screen.getByLabelText("Email"));
    expect(document.activeElement).not.toBe(screen.getByLabelText("Phone number", { exact: true }));
  });

  it("does not focus any field on a generic server error with no field-level issues", async () => {
    const user = userEvent.setup();
    mockedService.submit.mockRejectedValueOnce(new ApiError(500, "Something broke."));
    render(<BrandIntakeForm onSuccess={vi.fn()} />);

    await fillRequiredFields(user);
    const submitButton = screen.getByRole("button", { name: /send request/i });
    await user.click(submitButton);

    const { toast } = await import("sonner");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Something went wrong", { description: "Something broke." }));
    // Focus stays wherever the click left it (the submit button) — nothing
    // arbitrarily steals focus when there's no specific field to blame.
    expect(document.activeElement).toBe(submitButton);
  });

  it("does not focus any field on a 429 rate-limit response", async () => {
    const user = userEvent.setup();
    mockedService.submit.mockRejectedValueOnce(new ApiError(429, "Too many submissions."));
    render(<BrandIntakeForm onSuccess={vi.fn()} />);

    await fillRequiredFields(user);
    const submitButton = screen.getByRole("button", { name: /send request/i });
    await user.click(submitButton);

    const { toast } = await import("sonner");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Too many submissions", expect.anything()));
    expect(document.activeElement).toBe(submitButton);
  });
});

describe("BrandIntakeForm: duplicate-click prevention", () => {
  it("disables the submit button while a request is pending, preventing a second concurrent submission", async () => {
    const user = userEvent.setup();
    mockedService.submit.mockReturnValueOnce(new Promise(() => {}));
    render(<BrandIntakeForm onSuccess={vi.fn()} />);

    await fillRequiredFields(user);
    const submitButton = screen.getByRole("button", { name: /send request/i });
    await user.click(submitButton);
    await waitFor(() => expect(submitButton).toBeDisabled());

    await user.click(submitButton);

    expect(mockedService.submit).toHaveBeenCalledTimes(1);
  });
});
