import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "@/app/providers/auth-provider";
import { PortalSidebar } from "./portal-sidebar";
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

function renderSidebar(initialPath: string) {
  mockedAuthService.me.mockResolvedValueOnce({
    id: "1",
    email: "admin@example.com",
    role: "admin",
    name: null,
    onboardingComplete: null,
    hasPassword: true,
  });

  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <Routes>
          <Route path="/app/admin" element={<PortalSidebar role="admin" />} />
          <Route path="/app/admin/campaigns" element={<PortalSidebar role="admin" />} />
          <Route path="/app/admin/campaigns/:id/edit" element={<PortalSidebar role="admin" />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedAuthService.me.mockReset();
});

/** The active class is a bare `bg-surface-elevated` token; the inactive/hover state only ever has it as `hover:bg-surface-elevated/60`, so checking for the token as its own class (not prefixed by `hover:`) distinguishes them. */
function isActiveClass(className: string): boolean {
  return className.split(/\s+/).includes("bg-surface-elevated");
}

describe("PortalSidebar", () => {
  it("renders grouped section labels for the admin role", async () => {
    renderSidebar("/app/admin");
    await screen.findByRole("link", { name: /overview/i });

    expect(screen.getByText("People")).toBeInTheDocument();
    expect(screen.getByText("Financial Management")).toBeInTheDocument();
    expect(screen.getByText("System")).toBeInTheDocument();
  });

  it("highlights only Overview as active on the root route (exact match)", async () => {
    renderSidebar("/app/admin");
    const overview = await screen.findByRole("link", { name: /overview/i });
    const creators = screen.getByRole("link", { name: /creators/i });

    expect(isActiveClass(overview.className)).toBe(true);
    expect(isActiveClass(creators.className)).toBe(false);
  });

  it("keeps a parent nav item highlighted on a nested route (prefix match)", async () => {
    renderSidebar("/app/admin/campaigns/abc-123/edit");
    const campaigns = await screen.findByRole("link", { name: /^campaigns$/i });
    const overview = screen.getByRole("link", { name: /overview/i });

    expect(isActiveClass(campaigns.className)).toBe(true);
    expect(isActiveClass(overview.className)).toBe(false);
  });

  it("renders the account menu pinned alongside the nav", async () => {
    renderSidebar("/app/admin");
    await screen.findByRole("link", { name: /overview/i });
    expect(screen.getByRole("button", { name: /account menu/i })).toBeInTheDocument();
  });
});
