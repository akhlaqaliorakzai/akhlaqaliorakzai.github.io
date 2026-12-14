import * as React from "react";
import { authService, type RegisterCreatorInput } from "@/services/auth.service";
import type { Session } from "@/types";

/**
 * Real authentication, backed by the Express API in `backend/` (see
 * docs/BACKEND_ARCHITECTURE_DECISION.md). The session itself lives
 * server-side as an httpOnly cookie — this provider never reads or writes
 * any session/role data to localStorage; it only holds the current user's
 * public info (`id`/`email`/`role`) in React state for this page load, and
 * re-derives it from the server on every fresh mount via `authService.me()`.
 *
 * There is no way to "become" a role from the frontend: `session.role`
 * always comes from what `authService.me()`/`login()`/`register()` returned,
 * which is whatever the backend decided from its own database — see
 * backend/src/middleware/require-auth.ts.
 */

interface AuthContextValue {
  session: Session | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (input: RegisterCreatorInput) => Promise<void>;
  loginWithGoogle: (idToken: string) => Promise<void>;
  acceptInvitation: (token: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = React.useState<Session | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);

  // Session restoration after refresh: on first mount, ask the backend
  // whether the (httpOnly, so invisible to this code) session cookie is
  // still valid. Nothing renders behind a route guard until this resolves
  // — see AppLayout's `isLoading` check — so a logged-in user who refreshes
  // never gets bounced to /login before we've actually checked.
  React.useEffect(() => {
    let active = true;
    authService
      .me()
      .then((result) => {
        if (active) setSession(result);
      })
      .catch(() => {
        if (active) setSession(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const login = React.useCallback(async (email: string, password: string) => {
    const result = await authService.login(email, password);
    setSession(result);
  }, []);

  const register = React.useCallback(async (input: RegisterCreatorInput) => {
    const result = await authService.register(input);
    setSession(result);
  }, []);

  const loginWithGoogle = React.useCallback(async (idToken: string) => {
    const result = await authService.google(idToken);
    setSession(result);
  }, []);

  const acceptInvitation = React.useCallback(async (token: string, password: string) => {
    const result = await authService.acceptInvitation(token, password);
    setSession(result);
  }, []);

  const logout = React.useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      setSession(null);
    }
  }, []);

  const value = React.useMemo(
    () => ({ session, isLoading, login, register, loginWithGoogle, acceptInvitation, logout }),
    [session, isLoading, login, register, loginWithGoogle, acceptInvitation, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
