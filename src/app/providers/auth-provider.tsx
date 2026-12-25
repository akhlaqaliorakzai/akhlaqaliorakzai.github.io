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
  login: (email: string, password: string, rememberMe?: boolean) => Promise<void>;
  register: (input: RegisterCreatorInput) => Promise<void>;
  loginWithGoogle: (idToken: string, rememberMe?: boolean) => Promise<void>;
  acceptInvitation: (token: string, password: string) => Promise<void>;
  changePassword: (newPassword: string, currentPassword?: string) => Promise<void>;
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

  // Each of these only performs the mutation, then separately re-fetches
  // `/api/auth/me` for the actual session — `onboardingComplete` needs the
  // creator's social accounts, which none of these mutation responses
  // include, so `me()` is the one authoritative source. This also means a
  // freshly-created Google account's incomplete status is visible right
  // away, in the same tab, with no page reload needed.
  const login = React.useCallback(async (email: string, password: string, rememberMe = false) => {
    await authService.login(email, password, rememberMe);
    setSession(await authService.me());
  }, []);

  const register = React.useCallback(async (input: RegisterCreatorInput) => {
    await authService.register(input);
    setSession(await authService.me());
  }, []);

  const loginWithGoogle = React.useCallback(async (idToken: string, rememberMe = false) => {
    await authService.google(idToken, rememberMe);
    setSession(await authService.me());
  }, []);

  const acceptInvitation = React.useCallback(async (token: string, password: string) => {
    await authService.acceptInvitation(token, password);
    setSession(await authService.me());
  }, []);

  // Re-fetches afterward too — mainly so `session.hasPassword` flips from
  // false to true immediately for a Google-only account that just set one
  // for the first time, without needing a page reload to notice.
  const changePassword = React.useCallback(async (newPassword: string, currentPassword?: string) => {
    await authService.changePassword(newPassword, currentPassword);
    setSession(await authService.me());
  }, []);

  const logout = React.useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      setSession(null);
    }
  }, []);

  const value = React.useMemo(
    () => ({ session, isLoading, login, register, loginWithGoogle, acceptInvitation, changePassword, logout }),
    [session, isLoading, login, register, loginWithGoogle, acceptInvitation, changePassword, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
