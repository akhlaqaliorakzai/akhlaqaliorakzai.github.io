import * as React from "react";
import { toast } from "sonner";
import { useGoogleIdentityScript } from "@/hooks/use-google-identity-script";
import { ApiError } from "@/services/api-client";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

interface GoogleSignInButtonProps {
  /** Hands the raw ID token to the caller (expected to call `useAuth().loginWithGoogle`) — this component never calls the API itself, so there's one place that owns session state. */
  onCredential: (idToken: string) => Promise<void>;
  /** `undefined` = backend status not loaded yet; `false` = backend reports it disabled. */
  backendEnabled: boolean | undefined;
  backendReason?: string;
}

function ConfigNotice({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-dashed border-border-subtle bg-surface-elevated/50 p-3 text-center text-xs text-muted-foreground">
      {children}
    </div>
  );
}

/**
 * Renders Google's own official button (via Google Identity Services'
 * `renderButton`) rather than a hand-built one, so branding requirements
 * are satisfied automatically. Does nothing with the credential itself —
 * it is handed straight to the backend, which independently verifies it
 * (see backend/src/modules/auth/google.service.ts); this component never
 * decodes or trusts the token's claims on its own.
 */
export function GoogleSignInButton({ onCredential, backendEnabled, backendReason }: GoogleSignInButtonProps) {
  const buttonRef = React.useRef<HTMLDivElement>(null);
  const frontendConfigured = Boolean(CLIENT_ID);
  const scriptEnabled = frontendConfigured && backendEnabled === true;
  const { isReady, error } = useGoogleIdentityScript(scriptEnabled);
  const [exchangeError, setExchangeError] = React.useState<string | null>(null);

  // Keeps the latest `onCredential` reachable from the stable GSI callback
  // below without making the init effect depend on it. `onCredential` is
  // just a prop reference — recreated by the parent on every one of its
  // own renders (form validation, isSubmitting toggling, etc.) whether or
  // not the parent memoizes it — and re-running
  // `google.accounts.id.initialize()`/`renderButton()` on every one of
  // those unrelated renders is exactly the bug this avoids. Assigning
  // during render (not inside an effect) is deliberate and safe: the ref is
  // never read during render, only later from inside the GSI callback.
  const onCredentialRef = React.useRef(onCredential);
  onCredentialRef.current = onCredential;

  const handleCredential = React.useCallback(async (response: { credential: string }) => {
    setExchangeError(null);
    try {
      await onCredentialRef.current(response.credential);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't sign in with Google. Please try again.";
      setExchangeError(message);
      toast.error("Couldn't sign in with Google", { description: message });
    }
  }, []);

  React.useEffect(() => {
    if (!isReady || !CLIENT_ID || !buttonRef.current || !window.google) return;
    window.google.accounts.id.initialize({ client_id: CLIENT_ID, callback: handleCredential });

    const container = buttonRef.current;
    // `items-center` on this container's parent shrink-wraps the container
    // itself to zero width before Google renders into it, so the width that
    // actually reflects the real available space (net of the Card's own
    // padding) is the *parent's* — the parent has no `items-center` of its
    // own and stretches to fill it. GSI's `renderButton` only accepts a
    // fixed pixel width (200-400, per Google's docs) — never a percentage —
    // so a hardcoded value overflows a narrow Card at small viewports; this
    // measures the real container instead. In jsdom (no layout), clientWidth
    // is always 0, so `|| 320` preserves the previous fixed-width behavior
    // for tests.
    let lastRenderedWidth: number | null = null;
    const render = () => {
      const available = container.parentElement?.clientWidth || 320;
      const width = Math.max(200, Math.min(400, Math.floor(available)));
      if (width === lastRenderedWidth) return;
      lastRenderedWidth = width;
      window.google!.accounts.id.renderButton(container, {
        type: "standard",
        theme: "outline",
        size: "large",
        text: "continue_with",
        shape: "rectangular",
        width: String(width),
        logo_alignment: "left",
      });
    };

    render();
    window.addEventListener("resize", render);
    return () => window.removeEventListener("resize", render);
  }, [isReady, handleCredential]);

  if (!frontendConfigured) {
    return (
      <ConfigNotice>
        Sign in with Google isn't configured yet. (Missing <code>VITE_GOOGLE_CLIENT_ID</code> — see
        docs/SOCIAL_AUTH_AND_ANALYTICS.md.)
      </ConfigNotice>
    );
  }

  if (backendEnabled === false) {
    return <ConfigNotice>{backendReason ?? "Sign in with Google isn't configured on the server yet."}</ConfigNotice>;
  }

  if (backendEnabled === undefined) {
    return <div className="h-11 w-full animate-pulse rounded-full bg-surface-elevated" />;
  }

  if (error) {
    return <p className="text-center text-xs text-destructive">{error}</p>;
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <div ref={buttonRef} />
      {!isReady && <div className="h-11 w-full animate-pulse rounded-full bg-surface-elevated" />}
      {exchangeError && <p className="text-xs text-destructive">{exchangeError}</p>}
    </div>
  );
}
