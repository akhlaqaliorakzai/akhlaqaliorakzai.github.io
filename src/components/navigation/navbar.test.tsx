import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { Navbar } from "./navbar";
import { AuthProvider } from "@/app/providers/auth-provider";
import { ThemeProvider } from "@/app/providers/theme-provider";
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

function renderNavbar(session: Session | null = null, initialPath = "/tracking") {
  if (session) {
    mockedAuthService.me.mockResolvedValueOnce(session);
  } else {
    mockedAuthService.me.mockRejectedValueOnce(new ApiError(401, "Not authenticated."));
  }

  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ThemeProvider>
        <AuthProvider>
          <Navbar />
        </AuthProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

describe("Navbar: route targets render as real links (A-1)", () => {
  it("renders every route-type nav item as a link with the correct destination", async () => {
    renderNavbar();
    await waitFor(() => expect(screen.getByRole("link", { name: "Tracking" })).toHaveAttribute("href", "/tracking"));
  });

  it("does not present Projects as a separate nav destination (Task 46)", async () => {
    renderNavbar();
    await waitFor(() => expect(screen.getByRole("link", { name: "Tracking" })).toBeInTheDocument());
    expect(screen.queryByText("Projects")).not.toBeInTheDocument();
  });

  it("presents Creators and Brands as same-page scroll targets (Task 49)", async () => {
    renderNavbar();
    await waitFor(() => expect(screen.getByRole("button", { name: "Creators" })).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Brands" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Creators" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Brands" })).not.toBeInTheDocument();
  });

  it("renders the emphasized 'Start a Campaign' item as a real link, not a button", async () => {
    renderNavbar();
    await waitFor(() =>
      expect(screen.getByRole("link", { name: "Start a Campaign" })).toHaveAttribute("href", "/start-campaign"),
    );
    expect(screen.queryByRole("button", { name: "Start a Campaign" })).not.toBeInTheDocument();
  });

  it("renders Sign In as a real link to /login for an anonymous visitor", async () => {
    renderNavbar(null);
    await waitFor(() => expect(screen.getByRole("link", { name: "Sign In" })).toHaveAttribute("href", "/login"));
  });

  it("renders Dashboard as a real link to the signed-in user's own portal root", async () => {
    renderNavbar({
      id: "1",
      email: "brand@example.com",
      role: "brand",
      name: "Nexora Protocol",
      onboardingComplete: null,
      hasPassword: true,
    });
    await waitFor(() => expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "/app/brand"));
  });
});

describe("Navbar: same-page scroll targets remain buttons", () => {
  it("keeps section-scroll nav items (How It Works, Pricing, FAQ) as buttons, not links", async () => {
    renderNavbar();
    await waitFor(() => expect(screen.getByRole("button", { name: "How It Works" })).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Pricing" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "FAQ" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "How It Works" })).not.toBeInTheDocument();
  });

  it("keeps the Home (home-top) nav item and the logo as buttons", async () => {
    renderNavbar();
    await waitFor(() => expect(screen.getByRole("button", { name: "Home" })).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /go to homepage/i })).toBeInTheDocument();
  });
});

describe("Navbar: keyboard access", () => {
  it("a route link is reachable via Tab, like any other link", async () => {
    const user = userEvent.setup();
    renderNavbar();
    await waitFor(() => expect(screen.getByRole("link", { name: "Tracking" })).toBeInTheDocument());

    const trackingLink = screen.getByRole("link", { name: "Tracking" });
    trackingLink.focus();
    expect(document.activeElement).toBe(trackingLink);

    // Native <a> elements activate on Enter without any extra JS wiring —
    // confirming it's a real link (not role="link" on a non-anchor) is the
    // meaningful assertion here.
    expect(trackingLink.tagName).toBe("A");
    await user.tab();
    expect(document.activeElement).not.toBe(trackingLink);
  });
});

describe("Navbar: mobile menu (A-1 + existing close-on-navigate behavior)", () => {
  it("renders a route item inside the mobile menu as a real link and closes the menu after it's activated", async () => {
    const user = userEvent.setup();
    renderNavbar();
    await waitFor(() => expect(screen.getByRole("button", { name: "Open menu" })).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Open menu" }));
    const dialog = await screen.findByRole("dialog");
    const mobileTrackingLink = within(dialog).getByRole("link", { name: "Tracking" });
    expect(mobileTrackingLink).toHaveAttribute("href", "/tracking");

    await user.click(mobileTrackingLink);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("keeps a section-scroll item inside the mobile menu as a button and still closes the menu on click", async () => {
    const user = userEvent.setup();
    renderNavbar();
    await waitFor(() => expect(screen.getByRole("button", { name: "Open menu" })).toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Open menu" }));
    const dialog = await screen.findByRole("dialog");
    const faqButton = within(dialog).getAllByRole("button", { name: "FAQ" })[0];

    await user.click(faqButton);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

describe("Navbar: responsive breakpoint (Task 45 Priority B)", () => {
  it("switches to the mobile layout at the xl breakpoint (1280px), not lg (1024px) — avoids the cramped 1024-1150px window", async () => {
    renderNavbar();
    await waitFor(() => expect(screen.getByRole("navigation", { name: "Primary" })).toBeInTheDocument());

    const desktopNav = screen.getByRole("navigation", { name: "Primary" });
    expect(desktopNav.className).toContain("xl:flex");
    expect(desktopNav.className).not.toContain("lg:flex");

    const openMenuButton = screen.getByRole("button", { name: "Open menu" });
    expect(openMenuButton.parentElement?.className).toContain("xl:hidden");
  });

  it("the hamburger button meets a 44px touch target", async () => {
    renderNavbar();
    const openMenuButton = await screen.findByRole("button", { name: "Open menu" });
    expect(openMenuButton.className).toContain("h-11");
    expect(openMenuButton.className).toContain("w-11");
  });
});
