import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "@/app/providers/auth-provider";
import { PortalMobileDrawer } from "./portal-mobile-drawer";
import { authService } from "@/services/auth.service";

vi.mock("@/services/auth.service", () => ({
  authService: {
    me: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  },
}));

const mockedAuthService = vi.mocked(authService);

function Harness({ initialOpen = true }: { initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  return (
    <>
      <button onClick={() => setOpen(true)}>reopen</button>
      <PortalMobileDrawer role="admin" open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function renderDrawer() {
  mockedAuthService.me.mockResolvedValueOnce({
    id: "1",
    email: "admin@example.com",
    role: "admin",
    name: null,
    onboardingComplete: null,
    hasPassword: true,
  });

  return render(
    <MemoryRouter initialEntries={["/app/admin"]}>
      <AuthProvider>
        <Routes>
          <Route path="/app/admin" element={<Harness />} />
          <Route path="/app/admin/creators" element={<div>creators page content</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedAuthService.me.mockReset();
});

describe("PortalMobileDrawer", () => {
  it("renders the role's navigation and account menu when open", async () => {
    renderDrawer();
    expect(await screen.findByRole("link", { name: /overview/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /creators/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /account menu/i })).toBeInTheDocument();
  });

  it("closes when the close button is clicked", async () => {
    const user = userEvent.setup();
    renderDrawer();
    await screen.findByRole("link", { name: /overview/i });

    await user.click(screen.getByRole("button", { name: /close menu/i }));
    await waitFor(() => expect(screen.queryByRole("link", { name: /overview/i })).not.toBeInTheDocument());
  });

  it("closes on Escape", async () => {
    const user = userEvent.setup();
    renderDrawer();
    await screen.findByRole("link", { name: /overview/i });

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("link", { name: /overview/i })).not.toBeInTheDocument());
  });

  it("closes and navigates when a nav item is clicked", async () => {
    const user = userEvent.setup();
    renderDrawer();
    await screen.findByRole("link", { name: /overview/i });

    await user.click(screen.getByRole("link", { name: /creators/i }));

    await waitFor(() => expect(screen.getByText("creators page content")).toBeInTheDocument());
    expect(screen.queryByRole("link", { name: /overview/i })).not.toBeInTheDocument();
  });
});
