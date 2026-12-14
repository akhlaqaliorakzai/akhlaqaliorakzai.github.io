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
            children: [{ index: true, element: <div>creator overview content</div> }],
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
    mockSession({ id: "1", email: "brand@example.com", role: "brand" });
    renderAppTree("/app/admin");
    await waitFor(() => expect(screen.getByText("unauthorized screen")).toBeInTheDocument());
    expect(screen.queryByText("admin overview content")).not.toBeInTheDocument();
  });

  it("blocks a creator session from reaching the brand branch", async () => {
    mockSession({ id: "1", email: "creator@example.com", role: "creator" });
    renderAppTree("/app/brand");
    await waitFor(() => expect(screen.getByText("unauthorized screen")).toBeInTheDocument());
    expect(screen.queryByText("brand overview content")).not.toBeInTheDocument();
  });

  it("blocks an admin session from reaching the creator branch (admin is not creator)", async () => {
    mockSession({ id: "1", email: "admin@example.com", role: "admin" });
    renderAppTree("/app/creator");
    await waitFor(() => expect(screen.getByText("unauthorized screen")).toBeInTheDocument());
    expect(screen.queryByText("creator overview content")).not.toBeInTheDocument();
  });

  it("lets an admin session reach the admin branch", async () => {
    mockSession({ id: "1", email: "admin@example.com", role: "admin" });
    renderAppTree("/app/admin");
    await waitFor(() => expect(screen.getByText("admin overview content")).toBeInTheDocument());
  });

  it("lets a brand session reach its own branch", async () => {
    mockSession({ id: "1", email: "brand@example.com", role: "brand" });
    renderAppTree("/app/brand");
    await waitFor(() => expect(screen.getByText("brand overview content")).toBeInTheDocument());
  });

  it("lets a creator session reach its own branch", async () => {
    mockSession({ id: "1", email: "creator@example.com", role: "creator" });
    renderAppTree("/app/creator");
    await waitFor(() => expect(screen.getByText("creator overview content")).toBeInTheDocument());
  });

  it("keeps an unmatched /app/* path inside the portal shell, not the public 404", async () => {
    mockSession({ id: "1", email: "admin@example.com", role: "admin" });
    renderAppTree("/app/this-does-not-exist");
    await waitFor(() => expect(screen.getByText("portal 404")).toBeInTheDocument());
    expect(screen.queryByText("public 404")).not.toBeInTheDocument();
  });
});
