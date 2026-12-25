import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ErrorBoundary } from "./error-boundary";

/** Throws on render when `shouldThrow` is true; otherwise renders normal content. */
function Bomb({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error("bomb-detonated-secret-detail");
  }
  return <div>safe content</div>;
}

/**
 * Holds the "is this still broken" flag OUTSIDE the boundary, with a plain
 * button to flip it — simulates "the underlying failure is removed"
 * independently of the boundary's own reset, since the boundary itself
 * stops rendering `children` at all once it has caught an error.
 */
function Harness({ initialShouldThrow }: { initialShouldThrow: boolean }) {
  const [shouldThrow, setShouldThrow] = useState(initialShouldThrow);
  return (
    <div>
      <button onClick={() => setShouldThrow(false)}>fix the underlying problem</button>
      <ErrorBoundary>
        <Bomb shouldThrow={shouldThrow} />
      </ErrorBoundary>
    </div>
  );
}

let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  // React itself also logs a caught error to the console in dev mode
  // (separately from this boundary's own componentDidCatch call) — this is
  // expected, documented React behavior for every test in this file that
  // intentionally throws, not something to leave unhandled or suppress
  // globally for the rest of the suite.
  consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  consoleErrorSpy.mockRestore();
});

describe("ErrorBoundary: normal rendering", () => {
  it("renders children normally when nothing throws", () => {
    render(
      <ErrorBoundary>
        <Bomb shouldThrow={false} />
      </ErrorBoundary>,
    );

    expect(screen.getByText("safe content")).toBeInTheDocument();
    expect(screen.queryByText("Something went wrong")).not.toBeInTheDocument();
  });
});

describe("ErrorBoundary: catching a descendant error", () => {
  it("catches a render error and shows the fallback instead of the crashing component", () => {
    render(
      <ErrorBoundary>
        <Bomb shouldThrow={true} />
      </ErrorBoundary>,
    );

    expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeInTheDocument();
    expect(screen.queryByText("safe content")).not.toBeInTheDocument();
  });

  it("never exposes the error's message, a stack trace, or other technical detail to the user", () => {
    render(
      <ErrorBoundary>
        <Bomb shouldThrow={true} />
      </ErrorBoundary>,
    );

    expect(screen.queryByText(/bomb-detonated-secret-detail/)).not.toBeInTheDocument();
    expect(screen.queryByText(/at Bomb|\.tsx:\d+|componentStack/i)).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/bomb-detonated-secret-detail/);
  });

  it("reports the error through console.error (the project's existing, only logging mechanism) and nowhere else", () => {
    render(
      <ErrorBoundary>
        <Bomb shouldThrow={true} />
      </ErrorBoundary>,
    );

    const reportedByBoundary = consoleErrorSpy.mock.calls.some((call: unknown[]) =>
      String(call[0]).startsWith("ErrorBoundary caught an error"),
    );
    expect(reportedByBoundary).toBe(true);
  });
});

describe("ErrorBoundary: recovery action", () => {
  it("'Try again' remounts the children — if the underlying failure is still present, the fallback reappears", async () => {
    const user = userEvent.setup();
    render(<Harness initialShouldThrow={true} />);

    expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));

    // The underlying Bomb still throws (we never fixed it), so the
    // boundary catches it again — retrying never silently "fixes" anything
    // the task didn't actually resolve.
    expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeInTheDocument();
  });

  it("'Try again' renders the recovered child once the underlying failure is actually removed", async () => {
    const user = userEvent.setup();
    render(<Harness initialShouldThrow={true} />);

    expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "fix the underlying problem" }));
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(screen.getByText("safe content")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Something went wrong" })).not.toBeInTheDocument();
  });
});

describe("ErrorBoundary: fallback accessibility", () => {
  it("uses a real heading and real buttons, both reachable by keyboard", async () => {
    const user = userEvent.setup();
    render(
      <ErrorBoundary>
        <Bomb shouldThrow={true} />
      </ErrorBoundary>,
    );

    const heading = screen.getByRole("heading", { name: "Something went wrong" });
    expect(heading.tagName).toBe("H1");

    const tryAgain = screen.getByRole("button", { name: "Try again" });
    const goHome = screen.getByRole("link", { name: "Go to homepage" });
    expect(goHome).toHaveAttribute("href");

    tryAgain.focus();
    expect(document.activeElement).toBe(tryAgain);

    await user.tab();
    expect(document.activeElement).toBe(goHome);
  });
});
