import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { CreatorRegisterForm } from "./creator-register-form";
import { AuthProvider } from "@/app/providers/auth-provider";
import { authService } from "@/services/auth.service";
import { ApiError } from "@/services/api-client";

vi.mock("@/services/auth.service", () => ({
  authService: {
    me: vi.fn(),
    register: vi.fn(),
  },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockedAuthService = vi.mocked(authService);

function renderForm() {
  return render(
    <MemoryRouter initialEntries={["/join"]}>
      <AuthProvider>
        <CreatorRegisterForm />
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedAuthService.me.mockReset().mockRejectedValue(new ApiError(401, "Not authenticated."));
  mockedAuthService.register.mockReset();
});

describe("CreatorRegisterForm: accessible error association (A-2/A-3)", () => {
  it("marks every required field aria-required", () => {
    renderForm();
    expect(screen.getByLabelText("Name")).toHaveAttribute("aria-required", "true");
    expect(screen.getByLabelText("Country / region")).toHaveAttribute("aria-required", "true");
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-required", "true");
    expect(screen.getByLabelText("Password")).toHaveAttribute("aria-required", "true");
    expect(screen.getByLabelText("X profile URL")).toHaveAttribute("aria-required", "true");
  });

  it("the Password field's description slot starts as a hint and keeps the same id once it becomes an error", async () => {
    const user = userEvent.setup();
    renderForm();

    const password = screen.getByLabelText("Password");
    const idBefore = password.getAttribute("aria-describedby");
    expect(idBefore).toBeTruthy();
    expect(document.getElementById(idBefore!)).toHaveTextContent("At least 10 characters, with a letter and a number.");

    await user.type(screen.getByLabelText("Name"), "Jordan Lee");
    await user.type(screen.getByLabelText("Country / region"), "Canada");
    await user.type(screen.getByLabelText("Email"), "jordan@example.com");
    await user.type(password, "short1");
    await user.type(screen.getByLabelText("X profile URL"), "https://x.com/jordan");
    await user.click(screen.getByRole("button", { name: /create my account/i }));

    await waitFor(() => expect(password).toHaveAttribute("aria-invalid", "true"));
    expect(password.getAttribute("aria-describedby")).toBe(idBefore);
    expect(document.getElementById(idBefore!)).toHaveTextContent("Password must be at least 10 characters");
  });

  it("links a plain error-only field (Name) to its message only once invalid", async () => {
    const user = userEvent.setup();
    renderForm();

    const name = screen.getByLabelText("Name");
    expect(name).not.toHaveAttribute("aria-describedby");

    await user.click(screen.getByRole("button", { name: /create my account/i }));

    await waitFor(() => expect(name).toHaveAttribute("aria-invalid", "true"));
    const describedBy = name.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy!)).toHaveTextContent("Name is too short");
  });
});

describe("CreatorRegisterForm: password visibility toggle (Task 45 Priority G)", () => {
  it("reveals the typed password without clearing it, and preserves the hint/error description slot", async () => {
    const user = userEvent.setup();
    renderForm();

    const password = screen.getByLabelText("Password");
    const describedBy = password.getAttribute("aria-describedby");
    await user.type(password, "Abcdefgh1");

    await user.click(screen.getByRole("button", { name: "Show password" }));

    expect(password).toHaveAttribute("type", "text");
    expect(password).toHaveValue("Abcdefgh1");
    // Toggling visibility doesn't disturb the field's own aria-describedby wiring.
    expect(password.getAttribute("aria-describedby")).toBe(describedBy);
  });
});
