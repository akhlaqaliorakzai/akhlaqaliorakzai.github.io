import * as React from "react";

const SCRIPT_SRC = "https://accounts.google.com/gsi/client";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential: string }) => void;
          }) => void;
          renderButton: (parent: HTMLElement, options: Record<string, string>) => void;
        };
      };
    };
  }
}

let scriptLoadPromise: Promise<void> | null = null;

/** Loaded lazily (only by components that render a Google button), not from index.html — see CLAUDE.md. */
function loadGoogleIdentityScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (scriptLoadPromise) return scriptLoadPromise;

  scriptLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("Failed to load Google Identity Services")));
      return;
    }
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load Google Identity Services"));
    document.head.appendChild(script);
  });

  return scriptLoadPromise;
}

/** Resolves once `window.google.accounts.id` is available, or sets an error if the script fails to load. */
export function useGoogleIdentityScript(enabled: boolean) {
  const [isReady, setIsReady] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!enabled) return;
    let active = true;
    loadGoogleIdentityScript()
      .then(() => {
        if (active) setIsReady(true);
      })
      .catch(() => {
        if (active) setError("Couldn't load Google sign-in. Check your connection and try again.");
      });
    return () => {
      active = false;
    };
  }, [enabled]);

  return { isReady, error };
}
