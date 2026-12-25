import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AcceptInvitePage from "./accept-invite-page";
import { AuthProvider } from "@/app/providers/auth-provider";
import { authService } from "@/services/auth.service";
import { ApiError } from "@/services/api-client";

vi.mock("@/services/auth.service", () => ({
  authService: {
    me: vi.fn(),
    getInvitationPreview: vi.fn(),
    acceptInvitation: vi.fn(),
  },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockedAuthService = vi.mocked(authService);

function renderPage(token = "valid-token") {
  return render(
    <MemoryRouter initialEntries={[`/accept-invite/${token}`]}>
      <AuthProvider>
        <Routes>
          <Route path="/accept-invite/:token" element={<AcceptInvitePage />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedAuthService.me.mockReset().mockRejectedValue(new ApiError(401, "Not authenticated."));
  mockedAuthService.getInvitationPreview.mockReset();
  mockedAuthService.acceptInvitation.mockReset();
});

describe("AcceptInvitePage: accessible error association (A-2/A-3)", () => {
  it("marks both password fields aria-required, with no aria-describedby before any error", async () => {
    mockedAuthService.getInvitationPreview.mockResolvedValueOnce({
      email: "brand@example.com",
      companyName: "Nexora Protocol",
      contactName: "Jordan Lee",
    });
    renderPage();

    const password = await screen.findByLabelText("Password");
    const confirm = screen.getByLabelText("Confirm password");
    expect(password).toHaveAttribute("aria-required", "true");
    expect(confirm).toHaveAttribute("aria-required", "true");
    expect(password).not.toHaveAttribute("aria-describedby");
    expect(confirm).not.toHaveAttribute("aria-describedby");
  });

  it("links an invalid password field to its error message via aria-describedby and sets aria-invalid", async () => {
    const user = userEvent.setup();
    mockedAuthService.getInvitationPreview.mockResolvedValueOnce({
      email: "brand@example.com",
      companyName: "Nexora Protocol",
      contactName: "Jordan Lee",
    });
    renderPage();

    const password = await screen.findByLabelText("Password");
    await user.click(screen.getByRole("button", { name: /activate account/i }));

    await waitFor(() => expect(password).toHaveAttribute("aria-invalid", "true"));
    const describedBy = password.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy!)).toHaveTextContent("Password must be at least 10 characters");
  });
});

describe("AcceptInvitePage: SEO metadata (Task 44)", () => {
  it("is noindex, nofollow, with no canonical/Open Graph tags, and never leaks the invitation token into any metadata", async () => {
    mockedAuthService.getInvitationPreview.mockResolvedValueOnce({
      email: "brand@example.com",
      companyName: "Nexora Protocol",
      contactName: "Jordan Lee",
    });
    const secretToken = "super-secret-one-time-token-xyz";
    renderPage(secretToken);

    await screen.findByLabelText("Password");

    expect(document.title).toBe("Accept Invitation — Creator League");
    expect(document.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex, nofollow");
    expect(document.querySelector('link[rel="canonical"]')).toBeNull();
    expect(document.querySelector('meta[property="og:url"]')).toBeNull();
    expect(document.title).not.toContain(secretToken);
    expect(document.head.innerHTML).not.toContain(secretToken);
  });
});

describe("AcceptInvitePage: password visibility toggle (Task 45 Priority G)", () => {
  it("each password field has its own independent show/hide toggle", async () => {
    const user = userEvent.setup();
    mockedAuthService.getInvitationPreview.mockResolvedValueOnce({
      email: "brand@example.com",
      companyName: "Nexora Protocol",
      contactName: "Jordan Lee",
    });
    renderPage();

    await user.type(await screen.findByLabelText("Password"), "NewPassw0rd1");
    await user.type(screen.getByLabelText("Confirm password"), "NewPassw0rd1");

    const toggles = screen.getAllByRole("button", { name: "Show password" });
    expect(toggles).toHaveLength(2);

    await user.click(toggles[0]);
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text");
    // Confirm password is unaffected by toggling Password's visibility.
    expect(screen.getByLabelText("Confirm password")).toHaveAttribute("type", "password");
  });
});

describe("AcceptInvitePage: expired/invalid invitation navigation (Task 45 Priority H)", () => {
  it("provides a real link back to the homepage, without ever rendering the token", async () => {
    mockedAuthService.getInvitationPreview.mockRejectedValueOnce(new Error("not found"));
    const secretToken = "another-secret-token-value";
    renderPage(secretToken);

    await screen.findByText("This invitation link is invalid or has expired");
    const homeLink = screen.getByRole("link", { name: /back to homepage/i });
    expect(homeLink).toHaveAttribute("href", "/");
    expect(document.body.innerHTML).not.toContain(secretToken);
  });
});
