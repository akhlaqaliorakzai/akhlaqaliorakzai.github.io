import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HeroSection } from "./hero-section";

function mockPrefersReducedMotion(matches: boolean) {
  // framer-motion's own useReducedMotion queries "(prefers-reduced-motion)"
  // (no ": reduce" value) — see node_modules/framer-motion/dist/es/utils/
  // reduced-motion/index.mjs. Match loosely on the feature name so this
  // stays correct even if the exact query string changes slightly.
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query.includes("prefers-reduced-motion") ? matches : false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

function renderHero() {
  return render(
    <MemoryRouter>
      <HeroSection />
    </MemoryRouter>,
  );
}

const originalMatchMedia = window.matchMedia;

afterEach(() => {
  window.matchMedia = originalMatchMedia;
});

describe("HeroSection: reduced-motion support (Task 45 Priority D)", () => {
  // framer-motion's useReducedMotion() lazily initializes a module-level
  // singleton the first time it's called and never re-reads
  // window.matchMedia again after that within the same module graph — so
  // this file deliberately asserts only the "reduced motion requested"
  // case here. The "normal, unmodified matchMedia" case is already
  // covered by every other test that renders HeroSection without mocking
  // matchMedia at all (e.g. home-page.test.tsx), which keeps this test
  // from contaminating that shared singleton for other tests in this file.
  it("skips the entrance animation and renders at full opacity immediately when the OS requests reduced motion", () => {
    mockPrefersReducedMotion(true);
    renderHero();

    const heading = screen.getByRole("heading", { name: /run creator campaigns/i });
    const animatedWrapper = heading.closest("div")!;
    // With initial={false}, framer-motion renders directly at the
    // `animate` target — opacity 1 from the very first paint, never 0.
    expect(animatedWrapper.style.opacity).toBe("1");
  });
});
