import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { AuthProvider } from "@/app/providers/auth-provider";
import { ThemeProvider } from "@/app/providers/theme-provider";
import { AppLayout } from "@/app/layouts/app-layout";
import { RouteGuard } from "@/app/layouts/route-guard";
import { authService } from "@/services/auth.service";
import { ApiError } from "@/services/api-client";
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

function mockSession(session: Session | null) {
  if (session) {
    mockedAuthService.me.mockResolvedValueOnce(session);
  } else {
    mockedAuthService.me.mockRejectedValueOnce(new ApiError(401, "Not authenticated."));
  }
}

/**
 * Mirrors the shape of the real router (src/app/router/index.tsx): a public
 * tree with its own catch-all, and a separate `/app` tree — guarded role
 * branches plus its *own* catch-all — so these tests exercise the same
 * route-ranking behavior the real app relies on, not just the guard
 * component in isolation.
 */
function renderAppTree(initialPath: string) {
  const router = createMemoryRouter(
    [
      {
        path: "/login",
        element: <div>login screen</div>,
      },
      { path: "*", element: <div>public 404</div> },
      {
        path: "/app",
        element: <AppLayout />,
        children: [
          { path: "unauthorized", element: <div>unauthorized screen</div> },
          {
            path: "creator",
            element: <RouteGuard role="creator" />,
            children: [
              { index: true, element: <div>creator overview content</div> },
              { path: "profile", element: <div>creator profile content</div> },
            ],
          },
          {
            path: "brand",
            element: <RouteGuard role="brand" />,
            children: [{ index: true, element: <div>brand overview content</div> }],
          },
          {
            path: "admin",
            element: <RouteGuard role="admin" />,
            children: [{ index: true, element: <div>admin overview content</div> }],
          },
          { path: "*", element: <div>portal 404</div> },
        ],
      },
    ],
    { initialEntries: [initialPath] },
  );

  return render(
    <ThemeProvider>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </ThemeProvider>,
  );
}

describe("role isolation (AppLayout + RouteGuard)", () => {
  beforeEach(() => {
    mockedAuthService.me.mockReset();
  });

  it("redirects to /login when there is no session at all", async () => {
    mockSession(null);
    renderAppTree("/app/admin");
    await waitFor(() => expect(screen.getByText("login screen")).toBeInTheDocument());
  });

  it("blocks a brand session from reaching the admin branch", async () => {
    mockSession({ id: "1", email: "brand@example.com", role: "brand", name: "Acme Co", onboardingComplete: null, hasPassword: true });
    renderAppTree("/app/admin");
    await waitFor(() => expect(screen.getByText("unauthorized screen")).toBeInTheDocument());
    expect(screen.queryByText("admin overview content")).not.toBeInTheDocument();
  });

  it("blocks a creator session from reaching the brand branch", async () => {
    mockSession({ id: "1", email: "creator@example.com", role: "creator", name: "Jordan Lee", onboardingComplete: true, hasPassword: true });
    renderAppTree("/app/brand");
    await waitFor(() => expect(screen.getByText("unauthorized screen")).toBeInTheDocument());
    expect(screen.queryByText("brand overview content")).not.toBeInTheDocument();
  });

  it("blocks an admin session from reaching the creator branch (admin is not creator)", async () => {
    mockSession({ id: "1", email: "admin@example.com", role: "admin", name: null, onboardingComplete: null, hasPassword: true });
    renderAppTree("/app/creator");
    await waitFor(() => expect(screen.getByText("unauthorized screen")).toBeInTheDocument());
    expect(screen.queryByText("creator overview content")).not.toBeInTheDocument();
  });

  it("lets an admin session reach the admin branch", async () => {
    mockSession({ id: "1", email: "admin@example.com", role: "admin", name: null, onboardingComplete: null, hasPassword: true });
    renderAppTree("/app/admin");
    await waitFor(() => expect(screen.getByText("admin overview content")).toBeInTheDocument());
  });

  it("lets a brand session reach its own branch", async () => {
    mockSession({ id: "1", email: "brand@example.com", role: "brand", name: "Acme Co", onboardingComplete: null, hasPassword: true });
    renderAppTree("/app/brand");
    await waitFor(() => expect(screen.getByText("brand overview content")).toBeInTheDocument());
  });

  it("lets a creator session with a complete profile reach its own branch", async () => {
    mockSession({ id: "1", email: "creator@example.com", role: "creator", name: "Jordan Lee", onboardingComplete: true, hasPassword: true });
    renderAppTree("/app/creator");
    await waitFor(() => expect(screen.getByText("creator overview content")).toBeInTheDocument());
  });

  it("keeps an unmatched /app/* path inside the portal shell, not the public 404", async () => {
    mockSession({ id: "1", email: "admin@example.com", role: "admin", name: null, onboardingComplete: null, hasPassword: true });
    renderAppTree("/app/this-does-not-exist");
    await waitFor(() => expect(screen.getByText("portal 404")).toBeInTheDocument());
    expect(screen.queryByText("public 404")).not.toBeInTheDocument();
  });
});

describe("creator onboarding gate (RouteGuard)", () => {
  beforeEach(() => {
    mockedAuthService.me.mockReset();
  });

  it("redirects an incomplete creator session to the profile page instead of the overview", async () => {
    mockSession({ id: "1", email: "creator@example.com", role: "creator", name: "Jordan Lee", onboardingComplete: false, hasPassword: true });
    renderAppTree("/app/creator");
    await waitFor(() => expect(screen.getByText("creator profile content")).toBeInTheDocument());
    expect(screen.queryByText("creator overview content")).not.toBeInTheDocument();
  });

  it("still lets an incomplete creator session reach the profile page itself (so there's a way to finish it)", async () => {
    mockSession({ id: "1", email: "creator@example.com", role: "creator", name: "Jordan Lee", onboardingComplete: false, hasPassword: true });
    renderAppTree("/app/creator/profile");
    await waitFor(() => expect(screen.getByText("creator profile content")).toBeInTheDocument());
  });

  it("never applies the onboarding redirect to a brand or admin session", async () => {
    mockSession({ id: "1", email: "brand@example.com", role: "brand", name: "Acme Co", onboardingComplete: null, hasPassword: true });
    renderAppTree("/app/brand");
    await waitFor(() => expect(screen.getByText("brand overview content")).toBeInTheDocument());
  });
});

describe("AppLayout: SEO metadata (Task 44)", () => {
  beforeEach(() => {
    mockedAuthService.me.mockReset();
  });

  it("sets a blanket noindex, nofollow for the whole authenticated portal, with no canonical/Open Graph tags", async () => {
    mockSession({ id: "1", email: "admin@example.com", role: "admin", name: null, onboardingComplete: null, hasPassword: true });
    renderAppTree("/app/admin");
    await waitFor(() => expect(screen.getByText("admin overview content")).toBeInTheDocument());

    expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex, nofollow");
    expect(document.querySelector('link[rel="canonical"]')).toBeNull();
    expect(document.querySelector('meta[property="og:title"]')).toBeNull();
  });

  it("applies the same blanket noindex, nofollow even on the portal's own 404 branch", async () => {
    mockSession({ id: "1", email: "admin@example.com", role: "admin", name: null, onboardingComplete: null, hasPassword: true });
    renderAppTree("/app/this-does-not-exist");
    await waitFor(() => expect(screen.getByText("portal 404")).toBeInTheDocument());

    expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex, nofollow");
  });
});
