import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { MobileNav } from "./mobile-nav";

function renderDrawer(open = true) {
  const onClose = vi.fn();
  render(
    <MemoryRouter>
      <MobileNav
        open={open}
        onClose={onClose}
        isItemActive={() => false}
        authAction={{ label: "Sign In", target: { type: "route", path: "/login" } }}
      />
    </MemoryRouter>,
  );
  return { onClose };
}

describe("MobileNav: short-viewport scroll structure (Task 45 Priority C)", () => {
  it("caps the drawer's height relative to the viewport and lets the nav list scroll internally", async () => {
    renderDrawer();
    const dialog = await screen.findByRole("dialog");

    expect(dialog.className).toContain("max-h-[calc(100dvh-1.5rem)]");
    expect(dialog.className).toContain("flex");
    expect(dialog.className).toContain("flex-col");

    const nav = screen.getByRole("navigation", { name: "Mobile primary" });
    expect(nav.className).toContain("overflow-y-auto");
  });

  it("keeps the header (with the close control) outside the scrolling region, so it never scrolls out of reach", async () => {
    renderDrawer();
    await screen.findByRole("dialog");

    const closeButton = screen.getByRole("button", { name: "Close menu" });
    const header = closeButton.closest("div");
    expect(header?.className).toContain("shrink-0");
  });

  it("the close button meets a 44px touch target", async () => {
    renderDrawer();
    const closeButton = await screen.findByRole("button", { name: "Close menu" });
    expect(closeButton.className).toContain("h-11");
    expect(closeButton.className).toContain("w-11");
  });
});

describe("MobileNav: Creators and Brands nav items (Task 49)", () => {
  it("renders Creators and Brands as section-scroll buttons and closes the drawer on selection", async () => {
    const user = userEvent.setup();
    const { onClose } = renderDrawer();
    const dialog = await screen.findByRole("dialog");

    const creatorsButton = within(dialog).getByRole("button", { name: "Creators" });
    const brandsButton = within(dialog).getByRole("button", { name: "Brands" });
    expect(creatorsButton).toBeInTheDocument();
    expect(brandsButton).toBeInTheDocument();

    await user.click(brandsButton);
    expect(onClose).toHaveBeenCalled();
  });
});

describe("MobileNav: keyboard accessibility (regression)", () => {
  it("Escape closes the drawer", async () => {
    const user = userEvent.setup();
    const { onClose } = renderDrawer();
    await screen.findByRole("dialog");

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });
});
