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

  const handleCredential = React.useCallback(
    async (response: { credential: string }) => {
      setExchangeError(null);
      try {
        await onCredential(response.credential);
      } catch (err) {
        const message = err instanceof ApiError ? err.message : "Couldn't sign in with Google. Please try again.";
        setExchangeError(message);
        toast.error("Couldn't sign in with Google", { description: message });
      }
    },
    [onCredential],
  );

  React.useEffect(() => {
    if (!isReady || !CLIENT_ID || !buttonRef.current || !window.google) return;
    window.google.accounts.id.initialize({ client_id: CLIENT_ID, callback: handleCredential });
    window.google.accounts.id.renderButton(buttonRef.current, {
      type: "standard",
      theme: "outline",
      size: "large",
      text: "continue_with",
      shape: "rectangular",
      width: "320",
      logo_alignment: "left",
    });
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
