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
