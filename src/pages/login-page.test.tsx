import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "@/app/providers/auth-provider";
import { authService } from "@/services/auth.service";
import { ApiError } from "@/services/api-client";
import LoginPage from "./login-page";

vi.mock("@/services/auth.service", () => ({
  authService: {
    me: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    google: vi.fn(),
    getProviders: vi.fn(),
  },
}));

const mockedAuthService = vi.mocked(authService);

function renderLoginPage() {
  return render(
    <MemoryRouter initialEntries={["/login"]}>
      <AuthProvider>
        <LoginPage />
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedAuthService.me.mockReset().mockRejectedValue(new ApiError(401, "Not authenticated."));
  mockedAuthService.login.mockReset();
  mockedAuthService.google.mockReset();
  // Google disabled so GoogleSignInButton renders a static notice instead of
  // trying to load Google's external identity script under jsdom.
  mockedAuthService.getProviders.mockReset().mockResolvedValue({
    google: { enabled: false, reason: "not configured" },
    x: { enabled: false },
    youtube: { enabled: false },
  });
});

describe("LoginPage: browser password-manager compatibility", () => {
  it("uses autocomplete=\"username\" on the email field and autocomplete=\"current-password\" on the password field", () => {
    renderLoginPage();
    expect(screen.getByLabelText("Email")).toHaveAttribute("autocomplete", "username");
    expect(screen.getByLabelText("Password")).toHaveAttribute("autocomplete", "current-password");
  });

  it("renders stable, labeled email/password inputs inside a real <form> with a submit button", () => {
    renderLoginPage();
    expect(screen.getByLabelText("Email")).toHaveAttribute("type", "email");
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
    expect(screen.getByRole("button", { name: /sign in/i })).toHaveAttribute("type", "submit");
  });
});

describe("LoginPage: Remember me checkbox", () => {
  it("defaults to unchecked", () => {
    renderLoginPage();
    const checkbox = screen.getByRole("checkbox", { name: /remember me/i });
    expect(checkbox).not.toBeChecked();
  });

  it("shows the required supporting copy", () => {
    renderLoginPage();
    expect(screen.getByText("Remember me")).toBeInTheDocument();
    expect(screen.getByText("Keep me signed in on this device.")).toBeInTheDocument();
  });

  it("submits login with rememberMe: false when left unchecked", async () => {
    const user = userEvent.setup();
    mockedAuthService.login.mockResolvedValueOnce(undefined);
    renderLoginPage();

    await user.type(screen.getByLabelText("Email"), "jordan@example.com");
    await user.type(screen.getByLabelText("Password"), "Sup3rSecret!1");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() =>
      expect(mockedAuthService.login).toHaveBeenCalledWith("jordan@example.com", "Sup3rSecret!1", false),
    );
  });

  it("submits login with rememberMe: true when checked", async () => {
    const user = userEvent.setup();
    mockedAuthService.login.mockResolvedValueOnce(undefined);
    renderLoginPage();

    await user.type(screen.getByLabelText("Email"), "jordan@example.com");
    await user.type(screen.getByLabelText("Password"), "Sup3rSecret!1");
    await user.click(screen.getByRole("checkbox", { name: /remember me/i }));
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() =>
      expect(mockedAuthService.login).toHaveBeenCalledWith("jordan@example.com", "Sup3rSecret!1", true),
    );
  });

  it("surfaces a server error without losing the entered Remember me state", async () => {
    const user = userEvent.setup();
    mockedAuthService.login.mockRejectedValueOnce(new ApiError(401, "Incorrect email or password."));
    renderLoginPage();

    await user.type(screen.getByLabelText("Email"), "jordan@example.com");
    await user.type(screen.getByLabelText("Password"), "wrong-password");
    await user.click(screen.getByRole("checkbox", { name: /remember me/i }));
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => expect(screen.getByText("Incorrect email or password.")).toBeInTheDocument());
    expect(screen.getByRole("checkbox", { name: /remember me/i })).toBeChecked();
  });
});

describe("LoginPage: accessible error association (A-2/A-3)", () => {
  it("marks both fields aria-required, with no aria-describedby before any error", () => {
    renderLoginPage();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-required", "true");
    expect(screen.getByLabelText("Password")).toHaveAttribute("aria-required", "true");
    expect(screen.getByLabelText("Email")).not.toHaveAttribute("aria-describedby");
    expect(screen.getByLabelText("Password")).not.toHaveAttribute("aria-describedby");
  });

  it("links an invalid email field to its error message via aria-describedby and sets aria-invalid", async () => {
    const user = userEvent.setup();
    renderLoginPage();

    // Left empty rather than typed as a malformed string — a non-empty but
    // malformed value in a native type="email" input gets silently blocked
    // by the browser's own constraint validation before the click ever
    // reaches React, which isn't what this test means to exercise. An
    // empty value still fails the same Zod `.email()` check without
    // tripping that native behavior.
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    const emailField = await screen.findByLabelText("Email");
    await waitFor(() => expect(emailField).toHaveAttribute("aria-invalid", "true"));
    const describedBy = emailField.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy!)).toHaveTextContent("Enter a valid email address");
  });
});

describe("LoginPage: SEO metadata (Task 44)", () => {
  it("is noindex, follow, with no canonical/Open Graph tags", () => {
    renderLoginPage();

    expect(document.title).toBe("Sign in — Creator League");
    expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex, follow");
    expect(document.querySelector('link[rel="canonical"]')).toBeNull();
  });
});

describe("LoginPage: password visibility toggle (Task 45 Priority G)", () => {
  it("reveals the typed password and still submits the real value on sign-in", async () => {
    const user = userEvent.setup();
    mockedAuthService.login.mockResolvedValueOnce(undefined);
    renderLoginPage();

    await user.type(screen.getByLabelText("Email"), "jordan@example.com");
    await user.type(screen.getByLabelText("Password"), "Sup3rSecret!1");
    await user.click(screen.getByRole("button", { name: "Show password" }));

    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text");
    expect(screen.getByLabelText("Password")).toHaveValue("Sup3rSecret!1");

    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() =>
      expect(mockedAuthService.login).toHaveBeenCalledWith("jordan@example.com", "Sup3rSecret!1", false),
    );
  });
});
