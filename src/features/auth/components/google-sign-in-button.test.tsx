import * as React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { GoogleSignInButton } from "./google-sign-in-button";

/**
 * `useGoogleIdentityScript` is mocked entirely so these tests control
 * `isReady`/`error` directly and never touch the real network — consistent
 * with how login-page.test.tsx already avoids loading Google's script under
 * jsdom. `VITE_GOOGLE_CLIENT_ID` is read from the real `.env.local` at
 * module-eval time (same ambient value the rest of the suite already
 * relies on for "frontendConfigured" to be true), so no env stubbing is
 * needed here either.
 */
const mockUseGoogleIdentityScript = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-google-identity-script", () => ({
  useGoogleIdentityScript: mockUseGoogleIdentityScript,
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const mockInitialize = vi.fn();
const mockRenderButton = vi.fn();

function getLastGsiCallback(): (response: { credential: string }) => void {
  const lastCall = mockInitialize.mock.calls.at(-1);
  return lastCall![0].callback;
}

beforeEach(() => {
  mockUseGoogleIdentityScript.mockReset().mockReturnValue({ isReady: true, error: null });
  mockInitialize.mockReset();
  mockRenderButton.mockReset();
  window.google = {
    accounts: { id: { initialize: mockInitialize, renderButton: mockRenderButton } },
  };
});

/** Renders GoogleSignInButton with a deliberately non-memoized `onCredential` — a fresh closure every render, exactly how an un-fixed parent (e.g. the old login-page.tsx) would pass it. */
function NonMemoizedHarness({ onCredentialCalls }: { onCredentialCalls: string[] }) {
  const [, forceRerender] = React.useReducer((c: number) => c + 1, 0);
  async function onCredential(idToken: string) {
    onCredentialCalls.push(idToken);
  }
  return (
    <>
      <GoogleSignInButton onCredential={onCredential} backendEnabled={true} />
      <button onClick={() => forceRerender()}>trigger unrelated rerender</button>
    </>
  );
}

describe("GoogleSignInButton: GSI init stability across ordinary re-renders", () => {
  it("initializes once when isReady becomes true, and does not re-initialize on a parent re-render that recreates onCredential", async () => {
    const calls: string[] = [];
    render(<NonMemoizedHarness onCredentialCalls={calls} />);

    await waitFor(() => expect(mockInitialize).toHaveBeenCalledTimes(1));
    expect(mockRenderButton).toHaveBeenCalledTimes(1);

    const user = (await import("@testing-library/user-event")).default.setup();
    await user.click(screen.getByRole("button", { name: "trigger unrelated rerender" }));
    await user.click(screen.getByRole("button", { name: "trigger unrelated rerender" }));
    await user.click(screen.getByRole("button", { name: "trigger unrelated rerender" }));

    // The bug this fixes: without the ref-stabilized callback, each of the
    // three unrelated re-renders above (each handing GoogleSignInButton a
    // brand-new `onCredential` closure) would have re-triggered the init
    // effect, calling these a second, third, and fourth time.
    expect(mockInitialize).toHaveBeenCalledTimes(1);
    expect(mockRenderButton).toHaveBeenCalledTimes(1);
  });

  it("still invokes the latest onCredential (no stale closure) after a re-render changes its identity", async () => {
    const first = vi.fn().mockResolvedValue(undefined);
    const second = vi.fn().mockResolvedValue(undefined);

    const { rerender } = render(<GoogleSignInButton onCredential={first} backendEnabled={true} />);
    await waitFor(() => expect(mockInitialize).toHaveBeenCalledTimes(1));

    rerender(<GoogleSignInButton onCredential={second} backendEnabled={true} />);
    // Still only initialized once — rerendering with a new onCredential
    // identity must not re-trigger GSI init.
    expect(mockInitialize).toHaveBeenCalledTimes(1);

    // Google's own library calls back later, asynchronously, well after any
    // of these renders — simulate that by invoking the captured callback
    // now and confirming it reaches the *current* prop, not the one that
    // was active when `initialize` was first called.
    const gsiCallback = getLastGsiCallback();
    gsiCallback({ credential: "fake-id-token" });

    await waitFor(() => expect(second).toHaveBeenCalledWith("fake-id-token"));
    expect(first).not.toHaveBeenCalled();
  });

  it("re-initializes exactly once when isReady transitions from false to true", async () => {
    mockUseGoogleIdentityScript.mockReturnValue({ isReady: false, error: null });
    const { rerender } = render(<GoogleSignInButton onCredential={vi.fn()} backendEnabled={true} />);
    expect(mockInitialize).not.toHaveBeenCalled();

    mockUseGoogleIdentityScript.mockReturnValue({ isReady: true, error: null });
    rerender(<GoogleSignInButton onCredential={vi.fn()} backendEnabled={true} />);

    await waitFor(() => expect(mockInitialize).toHaveBeenCalledTimes(1));
  });

  it("re-initializes on a genuine remount (not just a re-render)", async () => {
    const { unmount } = render(<GoogleSignInButton onCredential={vi.fn()} backendEnabled={true} />);
    await waitFor(() => expect(mockInitialize).toHaveBeenCalledTimes(1));

    unmount();
    render(<GoogleSignInButton onCredential={vi.fn()} backendEnabled={true} />);

    await waitFor(() => expect(mockInitialize).toHaveBeenCalledTimes(2));
  });

  it("still shows an inline error and toasts when the credential exchange rejects", async () => {
    const { toast } = await import("sonner");
    const onCredential = vi.fn().mockRejectedValue(new Error("boom"));
    render(<GoogleSignInButton onCredential={onCredential} backendEnabled={true} />);
    await waitFor(() => expect(mockInitialize).toHaveBeenCalledTimes(1));

    const gsiCallback = getLastGsiCallback();
    gsiCallback({ credential: "fake-id-token" });

    await waitFor(() => expect(screen.getByText("Couldn't sign in with Google. Please try again.")).toBeInTheDocument());
    expect(toast.error).toHaveBeenCalledWith(
      "Couldn't sign in with Google",
      expect.objectContaining({ description: "Couldn't sign in with Google. Please try again." }),
    );
  });
});
