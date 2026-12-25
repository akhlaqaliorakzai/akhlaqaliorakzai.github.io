import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import AdminAccountPage from "./admin-account-page";
import { useAuth } from "@/app/providers/auth-provider";
import type { Session } from "@/types/auth";

vi.mock("@/app/providers/auth-provider", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/services/auth.service", () => ({
  authService: { me: vi.fn(), changePassword: vi.fn() },
}));

const mockedUseAuth = vi.mocked(useAuth);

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

describe("AdminAccountPage", () => {
  it("renders the signed-in admin's email and the Change Password form", () => {
    mockedUseAuth.mockReturnValue({
      session: adminSession(),
      isLoading: false,
      login: vi.fn(),
      register: vi.fn(),
      loginWithGoogle: vi.fn(),
      acceptInvitation: vi.fn(),
      changePassword: vi.fn(),
      logout: vi.fn(),
    });

    render(<AdminAccountPage />);

    expect(screen.getByText("admin@example.com")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Change password" })).toBeInTheDocument();
    expect(screen.getByLabelText("Current password")).toBeInTheDocument();
  });
});
