import * as React from "react";
import { authService, type AuthProvidersResponse } from "@/services/auth.service";

/** `null` = not loaded yet (treat as "unknown," not "disabled," to avoid a flash of a disabled message). */
export function useAuthProviders(): AuthProvidersResponse | null {
  const [providers, setProviders] = React.useState<AuthProvidersResponse | null>(null);

  React.useEffect(() => {
    let active = true;
    authService
      .getProviders()
      .then((result) => {
        if (active) setProviders(result);
      })
      .catch(() => {
        if (active) setProviders({ google: { enabled: false }, x: { enabled: false }, youtube: { enabled: false } });
      });
    return () => {
      active = false;
    };
  }, []);

  return providers;
}
