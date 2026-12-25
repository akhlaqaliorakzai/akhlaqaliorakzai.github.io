import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "@/app/providers/auth-provider";
import { AccountMenu } from "./account-menu";
import { authService } from "@/services/auth.service";
import type { Session } from "@/types";

vi.mock("@/services/auth.service", () => ({
  authService: {
    me: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  },
}));

const mockedAuthService = vi.mocked(authService);

function renderWithSession(session: Session) {
  mockedAuthService.me.mockResolvedValueOnce(session);
  return render(
    <MemoryRouter initialEntries={["/app/brand"]}>
      <AuthProvider>
        <Routes>
          <Route path="/app/brand" element={<AccountMenu />} />
          <Route path="/app/brand/profile" element={<div>profile page content</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedAuthService.me.mockReset();
  mockedAuthService.logout.mockReset();
});

describe("AccountMenu", () => {
  it("shows the user's name (not the email) on the trigger, with initials for the avatar fallback", async () => {
    renderWithSession({
      id: "1",
      email: "acme@example.com",
      role: "brand",
      name: "Acme Co",
      onboardingComplete: null,
      hasPassword: true,
    });

    await waitFor(() => expect(screen.getByText("Acme Co")).toBeInTheDocument());
    expect(screen.queryByText("acme@example.com")).not.toBeInTheDocument();
  });

  it("falls back to a role label — never the raw email — on the trigger when no profile name exists (e.g. Admin)", async () => {
    renderWithSession({
      id: "1",
      email: "admin@example.com",
      role: "admin",
      name: null,
      onboardingComplete: null,
      hasPassword: true,
    });

    await waitFor(() => expect(screen.getByText("Admin account")).toBeInTheDocument());
    expect(screen.queryByText("admin@example.com")).not.toBeInTheDocument();
  });

  it("reveals the email only inside the opened menu, alongside a profile link and logout", async () => {
    const user = userEvent.setup();
    renderWithSession({
      id: "1",
      email: "acme@example.com",
      role: "brand",
      name: "Acme Co",
      onboardingComplete: null,
      hasPassword: true,
    });

    await waitFor(() => expect(screen.getByRole("button", { name: /account menu/i })).toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: /account menu/i }));

    expect(await screen.findByText("acme@example.com")).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /view profile/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /log out/i })).toBeInTheDocument();
  });

  it("navigates to the role's profile/account route when selected", async () => {
    const user = userEvent.setup();
    renderWithSession({
      id: "1",
      email: "acme@example.com",
      role: "brand",
      name: "Acme Co",
      onboardingComplete: null,
      hasPassword: true,
    });

    await user.click(await screen.findByRole("button", { name: /account menu/i }));
    await user.click(screen.getByRole("menuitem", { name: /view profile/i }));

    await waitFor(() => expect(screen.getByText("profile page content")).toBeInTheDocument());
  });

  it("calls logout when Log out is selected", async () => {
    const user = userEvent.setup();
    mockedAuthService.logout.mockResolvedValueOnce(undefined);
    renderWithSession({
      id: "1",
      email: "acme@example.com",
      role: "brand",
      name: "Acme Co",
      onboardingComplete: null,
      hasPassword: true,
    });

    await user.click(await screen.findByRole("button", { name: /account menu/i }));
    await user.click(screen.getByRole("menuitem", { name: /log out/i }));

    await waitFor(() => expect(mockedAuthService.logout).toHaveBeenCalledTimes(1));
  });

  it("shows 'Account settings' (not 'View profile') for an admin session", async () => {
    const user = userEvent.setup();
    renderWithSession({
      id: "1",
      email: "admin@example.com",
      role: "admin",
      name: null,
      onboardingComplete: null,
      hasPassword: true,
    });

    await user.click(await screen.findByRole("button", { name: /account menu/i }));
    expect(screen.getByRole("menuitem", { name: /account settings/i })).toBeInTheDocument();
  });
});
