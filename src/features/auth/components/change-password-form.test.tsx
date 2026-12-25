import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChangePasswordForm } from "./change-password-form";
import { AuthProvider } from "@/app/providers/auth-provider";
import { authService } from "@/services/auth.service";
import { ApiError } from "@/services/api-client";
import type { Session } from "@/types/auth";

vi.mock("@/services/auth.service", () => ({
  authService: { me: vi.fn(), changePassword: vi.fn() },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockedAuthService = vi.mocked(authService);

const VALID_CURRENT = "OldPassw0rd!";
const VALID_NEW = "NewPassw0rd1";

function adminSession(overrides: Partial<Session> = {}): Session {
  return {
    id: "admin-1",
    email: "admin@example.com",
    role: "admin",
    name: null,
    onboardingComplete: null,
    hasPassword: true,
    ...overrides,
  };
}

function renderForm() {
  return render(
    <AuthProvider>
      <ChangePasswordForm />
    </AuthProvider>,
  );
}

async function waitForFormReady() {
  await screen.findByRole("heading", { name: /change password|set a password/i });
}

beforeEach(() => {
  mockedAuthService.me.mockReset();
  mockedAuthService.changePassword.mockReset();
});

describe("ChangePasswordForm: initial rendering (admin session, hasPassword: true)", () => {
  it("renders the current, new, and confirm password fields with the 'Change password' heading and hint text", async () => {
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    renderForm();
    await waitForFormReady();

    expect(screen.getByRole("heading", { name: "Change password" })).toBeInTheDocument();
    expect(screen.getByLabelText("Current password")).toBeInTheDocument();
    expect(screen.getByLabelText("New password")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm new password")).toBeInTheDocument();
    expect(screen.getByText("At least 10 characters, with a letter and a number.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /update password/i })).toBeInTheDocument();
  });

  it("every password field is type=password (never exposed in plain text)", async () => {
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    renderForm();
    await waitForFormReady();

    expect(screen.getByLabelText("Current password")).toHaveAttribute("type", "password");
    expect(screen.getByLabelText("New password")).toHaveAttribute("type", "password");
    expect(screen.getByLabelText("Confirm new password")).toHaveAttribute("type", "password");
  });

  it("does not render any password-visibility (show/hide) control — none is implemented", async () => {
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    renderForm();
    await waitForFormReady();

    expect(screen.queryByRole("button", { name: /show password|hide password/i })).not.toBeInTheDocument();
  });
});

describe("ChangePasswordForm: 'set a password' variant (hasPassword: false)", () => {
  it("omits the current-password field and shows 'Set a password' copy", async () => {
    mockedAuthService.me.mockResolvedValueOnce(adminSession({ hasPassword: false }));
    renderForm();
    await waitForFormReady();

    expect(screen.getByRole("heading", { name: "Set a password" })).toBeInTheDocument();
    expect(screen.getByText(/your account was created with google/i)).toBeInTheDocument();
    expect(screen.queryByLabelText("Current password")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /set password/i })).toBeInTheDocument();
  });
});

describe("ChangePasswordForm: required-field validation", () => {
  it("rejects an empty submission without calling the service", async () => {
    const user = userEvent.setup();
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    renderForm();
    await waitForFormReady();

    await user.click(screen.getByRole("button", { name: /update password/i }));

    expect(await screen.findByText("Enter your current password")).toBeInTheDocument();
    expect(screen.getByText("Password must be at least 10 characters")).toBeInTheDocument();
    expect(screen.getByText("Re-enter your new password")).toBeInTheDocument();
    expect(mockedAuthService.changePassword).not.toHaveBeenCalled();
  });
});

describe("ChangePasswordForm: new-password confirmation matching", () => {
  it("rejects a confirmation that doesn't match the new password", async () => {
    const user = userEvent.setup();
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    renderForm();
    await waitForFormReady();

    await user.type(screen.getByLabelText("Current password"), VALID_CURRENT);
    await user.type(screen.getByLabelText("New password"), VALID_NEW);
    await user.type(screen.getByLabelText("Confirm new password"), "SomethingElse1");
    await user.click(screen.getByRole("button", { name: /update password/i }));

    expect(await screen.findByText("Passwords don't match")).toBeInTheDocument();
    expect(mockedAuthService.changePassword).not.toHaveBeenCalled();
  });
});

describe("ChangePasswordForm: password-strength rules (mirrors the backend's passwordSchema exactly)", () => {
  it("rejects a new password shorter than 10 characters", async () => {
    const user = userEvent.setup();
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    renderForm();
    await waitForFormReady();

    await user.type(screen.getByLabelText("Current password"), VALID_CURRENT);
    await user.type(screen.getByLabelText("New password"), "Short1");
    await user.type(screen.getByLabelText("Confirm new password"), "Short1");
    await user.click(screen.getByRole("button", { name: /update password/i }));

    expect(await screen.findByText("Password must be at least 10 characters")).toBeInTheDocument();
    expect(mockedAuthService.changePassword).not.toHaveBeenCalled();
  });

  it("rejects a 10+ character new password with no digit", async () => {
    const user = userEvent.setup();
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    renderForm();
    await waitForFormReady();

    await user.type(screen.getByLabelText("Current password"), VALID_CURRENT);
    await user.type(screen.getByLabelText("New password"), "OnlyLettersHere");
    await user.type(screen.getByLabelText("Confirm new password"), "OnlyLettersHere");
    await user.click(screen.getByRole("button", { name: /update password/i }));

    expect(await screen.findByText("Password must contain at least one letter and one number")).toBeInTheDocument();
    expect(mockedAuthService.changePassword).not.toHaveBeenCalled();
  });

  it("rejects a 10+ character new password with no letter", async () => {
    const user = userEvent.setup();
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    renderForm();
    await waitForFormReady();

    await user.type(screen.getByLabelText("Current password"), VALID_CURRENT);
    await user.type(screen.getByLabelText("New password"), "1234567890");
    await user.type(screen.getByLabelText("Confirm new password"), "1234567890");
    await user.click(screen.getByRole("button", { name: /update password/i }));

    expect(await screen.findByText("Password must contain at least one letter and one number")).toBeInTheDocument();
    expect(mockedAuthService.changePassword).not.toHaveBeenCalled();
  });

  it("accepts a new password at exactly the 10-character minimum with a letter and a number", async () => {
    const user = userEvent.setup();
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    mockedAuthService.changePassword.mockResolvedValueOnce(undefined);
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    renderForm();
    await waitForFormReady();

    await user.type(screen.getByLabelText("Current password"), VALID_CURRENT);
    await user.type(screen.getByLabelText("New password"), "Abcdefgh1");
    await user.type(screen.getByLabelText("Confirm new password"), "Abcdefgh1");
    // 9 chars — still one short; confirm it's still rejected before testing the true boundary.
    await user.click(screen.getByRole("button", { name: /update password/i }));
    expect(await screen.findByText("Password must be at least 10 characters")).toBeInTheDocument();

    await user.type(screen.getByLabelText("New password"), "9");
    await user.type(screen.getByLabelText("Confirm new password"), "9");
    await user.click(screen.getByRole("button", { name: /update password/i }));

    await waitFor(() => expect(mockedAuthService.changePassword).toHaveBeenCalledWith("Abcdefgh19", VALID_CURRENT));
  });
});

describe("ChangePasswordForm: valid submission", () => {
  it("calls authService.changePassword with exactly the new and current password", async () => {
    const user = userEvent.setup();
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    mockedAuthService.changePassword.mockResolvedValueOnce(undefined);
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    renderForm();
    await waitForFormReady();

    await user.type(screen.getByLabelText("Current password"), VALID_CURRENT);
    await user.type(screen.getByLabelText("New password"), VALID_NEW);
    await user.type(screen.getByLabelText("Confirm new password"), VALID_NEW);
    await user.click(screen.getByRole("button", { name: /update password/i }));

    await waitFor(() => expect(mockedAuthService.changePassword).toHaveBeenCalledWith(VALID_NEW, VALID_CURRENT));
    expect(mockedAuthService.changePassword).toHaveBeenCalledTimes(1);
  });

  it("re-fetches the session afterward (so hasPassword/UI can reflect the change without a reload)", async () => {
    const user = userEvent.setup();
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    mockedAuthService.changePassword.mockResolvedValueOnce(undefined);
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    renderForm();
    await waitForFormReady();

    await user.type(screen.getByLabelText("Current password"), VALID_CURRENT);
    await user.type(screen.getByLabelText("New password"), VALID_NEW);
    await user.type(screen.getByLabelText("Confirm new password"), VALID_NEW);
    await user.click(screen.getByRole("button", { name: /update password/i }));

    await waitFor(() => expect(mockedAuthService.me).toHaveBeenCalledTimes(2));
  });

  it("shows a success toast and resets all fields after a successful change", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    mockedAuthService.changePassword.mockResolvedValueOnce(undefined);
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    renderForm();
    await waitForFormReady();

    await user.type(screen.getByLabelText("Current password"), VALID_CURRENT);
    await user.type(screen.getByLabelText("New password"), VALID_NEW);
    await user.type(screen.getByLabelText("Confirm new password"), VALID_NEW);
    await user.click(screen.getByRole("button", { name: /update password/i }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Password changed", {
        description: "You've been kept signed in here; any other signed-in device has been signed out.",
      }),
    );
    await waitFor(() => expect(screen.getByLabelText("Current password")).toHaveValue(""));
    expect(screen.getByLabelText("New password")).toHaveValue("");
    expect(screen.getByLabelText("Confirm new password")).toHaveValue("");
  });

  it("shows the distinct 'Password set' toast copy when setting a password for the first time", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedAuthService.me.mockResolvedValueOnce(adminSession({ hasPassword: false }));
    mockedAuthService.changePassword.mockResolvedValueOnce(undefined);
    mockedAuthService.me.mockResolvedValueOnce(adminSession({ hasPassword: true }));
    renderForm();
    await waitForFormReady();

    await user.type(screen.getByLabelText("New password"), VALID_NEW);
    await user.type(screen.getByLabelText("Confirm new password"), VALID_NEW);
    await user.click(screen.getByRole("button", { name: /set password/i }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Password set", {
        description: "You can now sign in with email and password too.",
      }),
    );
    // The session refresh flips hasPassword to true, so the form re-renders as "Change password".
    await waitFor(() => expect(screen.getByRole("heading", { name: "Change password" })).toBeInTheDocument());
  });
});

describe("ChangePasswordForm: server-side failure handling", () => {
  it("shows the exact 'incorrect current password' message from the server and preserves the entered values", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    mockedAuthService.changePassword.mockRejectedValueOnce(new ApiError(401, "Current password is incorrect."));
    renderForm();
    await waitForFormReady();

    await user.type(screen.getByLabelText("Current password"), "WrongPassword1");
    await user.type(screen.getByLabelText("New password"), VALID_NEW);
    await user.type(screen.getByLabelText("Confirm new password"), VALID_NEW);
    await user.click(screen.getByRole("button", { name: /update password/i }));

    expect(await screen.findByText("Current password is incorrect.")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("Couldn't update your password", {
      description: "Current password is incorrect.",
    });
    expect(screen.getByLabelText("Current password")).toHaveValue("WrongPassword1");
    expect(screen.getByLabelText("New password")).toHaveValue(VALID_NEW);
    expect(screen.getByLabelText("Confirm new password")).toHaveValue(VALID_NEW);
    // Only one request total — no second /me call since the mutation itself never succeeded.
    expect(mockedAuthService.me).toHaveBeenCalledTimes(1);
  });

  it("shows a generic message when the failure is not an ApiError", async () => {
    const { toast } = await import("sonner");
    const user = userEvent.setup();
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    mockedAuthService.changePassword.mockRejectedValueOnce(new Error("network down"));
    renderForm();
    await waitForFormReady();

    await user.type(screen.getByLabelText("Current password"), VALID_CURRENT);
    await user.type(screen.getByLabelText("New password"), VALID_NEW);
    await user.type(screen.getByLabelText("Confirm new password"), VALID_NEW);
    await user.click(screen.getByRole("button", { name: /update password/i }));

    expect(await screen.findByText("Couldn't update your password.")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("Couldn't update your password", {
      description: "Couldn't update your password.",
    });
  });

  it("clears the previous server error once a corrected resubmission succeeds", async () => {
    const user = userEvent.setup();
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    mockedAuthService.changePassword.mockRejectedValueOnce(new ApiError(401, "Current password is incorrect."));
    renderForm();
    await waitForFormReady();

    await user.type(screen.getByLabelText("Current password"), "WrongPassword1");
    await user.type(screen.getByLabelText("New password"), VALID_NEW);
    await user.type(screen.getByLabelText("Confirm new password"), VALID_NEW);
    await user.click(screen.getByRole("button", { name: /update password/i }));
    await screen.findByText("Current password is incorrect.");

    mockedAuthService.changePassword.mockResolvedValueOnce(undefined);
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    await user.clear(screen.getByLabelText("Current password"));
    await user.type(screen.getByLabelText("Current password"), VALID_CURRENT);
    await user.click(screen.getByRole("button", { name: /update password/i }));

    await waitFor(() => expect(screen.queryByText("Current password is incorrect.")).not.toBeInTheDocument());
  });
});

describe("ChangePasswordForm: submit-button loading/disabled state and duplicate-submission prevention", () => {
  it("disables the submit button and shows a spinner while the request is in flight", async () => {
    const user = userEvent.setup();
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    mockedAuthService.changePassword.mockReturnValueOnce(new Promise(() => {}));
    renderForm();
    await waitForFormReady();

    await user.type(screen.getByLabelText("Current password"), VALID_CURRENT);
    await user.type(screen.getByLabelText("New password"), VALID_NEW);
    await user.type(screen.getByLabelText("Confirm new password"), VALID_NEW);
    const submitButton = screen.getByRole("button", { name: /update password/i });
    await user.click(submitButton);

    await waitFor(() => expect(submitButton).toBeDisabled());
    expect(submitButton.querySelector(".animate-spin")).toBeInTheDocument();
  });

  it("a second click while the first submission is still pending never results in a second service call", async () => {
    const user = userEvent.setup();
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    mockedAuthService.changePassword.mockReturnValueOnce(new Promise(() => {}));
    renderForm();
    await waitForFormReady();

    await user.type(screen.getByLabelText("Current password"), VALID_CURRENT);
    await user.type(screen.getByLabelText("New password"), VALID_NEW);
    await user.type(screen.getByLabelText("Confirm new password"), VALID_NEW);
    const submitButton = screen.getByRole("button", { name: /update password/i });
    await user.click(submitButton);
    await waitFor(() => expect(submitButton).toBeDisabled());

    // The button is disabled now, so a follow-up click is a no-op click on a disabled control.
    await user.click(submitButton);

    expect(mockedAuthService.changePassword).toHaveBeenCalledTimes(1);
  });

  it("re-enables the submit button after a failed submission", async () => {
    const user = userEvent.setup();
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    mockedAuthService.changePassword.mockRejectedValueOnce(new ApiError(401, "Current password is incorrect."));
    renderForm();
    await waitForFormReady();

    await user.type(screen.getByLabelText("Current password"), "WrongPassword1");
    await user.type(screen.getByLabelText("New password"), VALID_NEW);
    await user.type(screen.getByLabelText("Confirm new password"), VALID_NEW);
    const submitButton = screen.getByRole("button", { name: /update password/i });
    await user.click(submitButton);

    await waitFor(() => expect(submitButton).not.toBeDisabled());
  });
});

describe("ChangePasswordForm: accessible error association (A-2/A-3)", () => {
  it("marks each visible field aria-required, with a stable description slot that starts as a hint, not an error", async () => {
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    renderForm();
    await waitForFormReady();

    const current = screen.getByLabelText("Current password");
    const next = screen.getByLabelText("New password");
    const confirm = screen.getByLabelText("Confirm new password");

    expect(current).toHaveAttribute("aria-required", "true");
    expect(next).toHaveAttribute("aria-required", "true");
    expect(confirm).toHaveAttribute("aria-required", "true");

    // "New password" always has a description slot (hint when valid, error
    // when invalid), so its aria-describedby is present from the start.
    const nextDescribedBy = next.getAttribute("aria-describedby");
    expect(nextDescribedBy).toBeTruthy();
    expect(document.getElementById(nextDescribedBy!)).toHaveTextContent(
      "At least 10 characters, with a letter and a number.",
    );
    // "Confirm new password" has no persistent hint, so nothing to describe yet.
    expect(confirm).not.toHaveAttribute("aria-describedby");
  });

  it("switches the New password description slot from hint to error text on an invalid submission, same id", async () => {
    const user = userEvent.setup();
    mockedAuthService.me.mockResolvedValueOnce(adminSession());
    renderForm();
    await waitForFormReady();

    const next = screen.getByLabelText("New password");
    const idBefore = next.getAttribute("aria-describedby");

    await user.type(screen.getByLabelText("Current password"), VALID_CURRENT);
    await user.type(next, "short1");
    await user.type(screen.getByLabelText("Confirm new password"), "short1");
    await user.click(screen.getByRole("button", { name: /update password/i }));

    await waitFor(() => expect(next).toHaveAttribute("aria-invalid", "true"));
    expect(next.getAttribute("aria-describedby")).toBe(idBefore);
    expect(document.getElementById(idBefore!)).toHaveTextContent("Password must be at least 10 characters");
  });
});
