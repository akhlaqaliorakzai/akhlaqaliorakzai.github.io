import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

// We don't enable Vitest's `globals: true` (keeps `describe`/`it`/`expect`
// explicit imports instead of ambient globals), so React Testing Library's
// own auto-cleanup — which only self-registers when it detects a global
// `afterEach` — never kicks in. Register it ourselves instead.
afterEach(() => {
  cleanup();
});

// jsdom doesn't implement scrollIntoView at all — Radix UI's `Select` calls
// it internally when opening its listbox, which throws otherwise. A no-op
// is all any test needs: nothing here asserts on real scroll position.
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {};
}

// jsdom also doesn't implement PointerEvent capture methods Radix uses for
// pointer-based interactions (Select, Dialog, etc.) — no-ops are sufficient
// since these tests drive interactions via @testing-library/user-event,
// not real pointer hardware.
if (!Element.prototype.hasPointerCapture) {
  Element.prototype.hasPointerCapture = () => false;
}
if (!Element.prototype.setPointerCapture) {
  Element.prototype.setPointerCapture = () => {};
}
if (!Element.prototype.releasePointerCapture) {
  Element.prototype.releasePointerCapture = () => {};
}

// jsdom doesn't implement IntersectionObserver at all — the homepage
// scroll-spy (use-active-section.ts) constructs one as soon as any
// component renders while on "/", which throws otherwise. A no-op stub is
// sufficient since no test here asserts on real intersection callbacks.
if (typeof globalThis.IntersectionObserver === "undefined") {
  class NoopIntersectionObserver implements IntersectionObserver {
    readonly root: Element | Document | null = null;
    readonly rootMargin: string = "";
    readonly thresholds: ReadonlyArray<number> = [];
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords(): IntersectionObserverEntry[] {
      return [];
    }
  }
  globalThis.IntersectionObserver = NoopIntersectionObserver as unknown as typeof IntersectionObserver;
}
