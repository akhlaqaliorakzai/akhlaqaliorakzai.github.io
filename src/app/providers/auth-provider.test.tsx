import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthProvider, useAuth } from "@/app/providers/auth-provider";
import { authService } from "@/services/auth.service";
import { ApiError } from "@/services/api-client";

vi.mock("@/services/auth.service", () => ({
  authService: {
    me: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  },
}));

const mockedAuthService = vi.mocked(authService);

function TestConsumer() {
  const { session, isLoading, login, logout } = useAuth();
  return (
    <div>
      <p data-testid="loading">{isLoading ? "loading" : "ready"}</p>
      <p data-testid="session">{session ? `${session.role}:${session.email}` : "none"}</p>
      <button onClick={() => login("jordan@example.com", "password123")}>log in</button>
      <button onClick={() => logout()}>logout</button>
    </div>
  );
}

describe("AuthProvider (real backend-backed session)", () => {
  beforeEach(() => {
    mockedAuthService.me.mockReset();
    mockedAuthService.login.mockReset();
    mockedAuthService.register.mockReset();
    mockedAuthService.logout.mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("starts loading, then restores no session when the backend says unauthenticated", async () => {
    mockedAuthService.me.mockRejectedValueOnce(new ApiError(401, "Not authenticated."));

    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>,
    );

    expect(screen.getByTestId("loading")).toHaveTextContent("loading");
    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("ready"));
    expect(screen.getByTestId("session")).toHaveTextContent("none");
  });

  it("restores an existing session on mount when the backend confirms one", async () => {
    mockedAuthService.me.mockResolvedValueOnce({
      id: "1",
      email: "jordan@example.com",
      role: "creator",
    });

    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId("session")).toHaveTextContent("creator:jordan@example.com"),
    );
  });

  it("login() sets the session from whatever the backend returns", async () => {
    mockedAuthService.me.mockRejectedValueOnce(new ApiError(401, "Not authenticated."));
    mockedAuthService.login.mockResolvedValueOnce({
      id: "1",
      email: "jordan@example.com",
      role: "creator",
    });

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("ready"));
    await user.click(screen.getByText("log in"));

    await waitFor(() =>
      expect(screen.getByTestId("session")).toHaveTextContent("creator:jordan@example.com"),
    );
    expect(mockedAuthService.login).toHaveBeenCalledWith("jordan@example.com", "password123");
  });

  it("logout() clears the session even if already logged in", async () => {
    mockedAuthService.me.mockResolvedValueOnce({
      id: "1",
      email: "jordan@example.com",
      role: "creator",
    });
    mockedAuthService.logout.mockResolvedValueOnce(undefined);

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <TestConsumer />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId("session")).toHaveTextContent("creator:jordan@example.com"),
    );

    await user.click(screen.getByText("logout"));
    await waitFor(() => expect(screen.getByTestId("session")).toHaveTextContent("none"));
  });
});
