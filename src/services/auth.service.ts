import { apiClient } from "./api-client";
import type { Role, Session } from "@/types";

/** Matches the backend's Role enum (Prisma: CREATOR/BRAND/ADMIN) — see backend/prisma/schema.prisma. */
type BackendRole = "CREATOR" | "BRAND" | "ADMIN";

const ROLE_FROM_BACKEND: Record<BackendRole, Role> = {
  CREATOR: "creator",
  BRAND: "brand",
  ADMIN: "admin",
};

interface BackendUser {
  id: string;
  email: string;
  role: BackendRole;
}

/** The one field each profile shape actually has a human-readable name in — `/api/auth/me` already returns the full profile, this just reads the one field relevant to display. */
interface BackendProfile {
  displayName?: string;
  companyName?: string;
}

function toSession(
  user: BackendUser,
  profile: BackendProfile | null,
  onboardingComplete: boolean | null,
  hasPassword: boolean,
): Session {
  return {
    id: user.id,
    email: user.email,
    role: ROLE_FROM_BACKEND[user.role],
    name: profile?.displayName ?? profile?.companyName ?? null,
    onboardingComplete,
    hasPassword,
  };
}

export interface RegisterCreatorInput {
  name: string;
  email: string;
  password: string;
  countryRegion: string;
  xProfileUrl: string;
}

export interface AuthProviderStatus {
  enabled: boolean;
  reason?: string;
}

export interface AuthProvidersResponse {
  google: AuthProviderStatus;
  x: AuthProviderStatus;
  youtube: AuthProviderStatus;
}

/**
 * Real backend calls (see backend/src/modules/auth/). No mock, no
 * client-side role selection — the role on the returned Session always
 * comes from what the server decided, never from anything we send it.
 *
 * `register`/`login`/`google`/`acceptInvitation` only perform the
 * mutation and resolve `void` — they deliberately don't build the Session
 * themselves. `me()` is the one place `onboardingComplete` is computed
 * (it needs the creator's social accounts, which these mutation responses
 * don't include), so `AuthProvider` always follows each of these with a
 * `me()` call to get the authoritative, fully-current session. This is
 * what makes a freshly-created Google account's incomplete onboarding
 * status visible immediately, in the same browser tab, without needing a
 * page reload to pick it up.
 */
export const authService = {
  async register(input: RegisterCreatorInput): Promise<void> {
    await apiClient.post<{ user: BackendUser }>("/api/auth/register", input);
  },

  /**
   * `rememberMe` controls whether the backend issues a persistent session
   * cookie (survives browser restart, up to 14 days) or a true browser-
   * session cookie (dies when the browser closes) — see
   * backend/src/middleware/session.ts#applyRememberMe. Defaults to false,
   * i.e. the normal/non-persistent behavior.
   */
  async login(email: string, password: string, rememberMe = false): Promise<void> {
    await apiClient.post<{ user: BackendUser }>("/api/auth/login", { email, password, rememberMe });
  },

  /**
   * Sends the raw Google ID token to the backend, which independently
   * verifies its signature/audience/issuer/expiry/email-verified claim
   * (see backend/src/modules/auth/google.service.ts) before ever trusting
   * anything about who this is — this call never sends or trusts any
   * identity field the frontend itself extracted from the token.
   * `rememberMe` has the same meaning as `login()`'s.
   */
  async google(idToken: string, rememberMe = false): Promise<void> {
    await apiClient.post<{ user: BackendUser }>("/api/auth/google", { idToken, rememberMe });
  },

  /** Public, unauthenticated — lets the UI show real buttons for what's actually configured. */
  async getProviders(): Promise<AuthProvidersResponse> {
    return apiClient.get<AuthProvidersResponse>("/api/auth/providers");
  },

  async logout(): Promise<void> {
    await apiClient.post("/api/auth/logout");
  },

  /** Throws ApiError(401) if there's no valid session — callers treat that as "logged out." */
  async me(): Promise<Session> {
    const { user, profile, onboardingComplete, hasPassword } = await apiClient.get<{
      user: BackendUser;
      profile: BackendProfile | null;
      onboardingComplete: boolean | null;
      hasPassword: boolean;
    }>("/api/auth/me");
    return toSession(user, profile, onboardingComplete, hasPassword);
  },

  /** Throws ApiError(400) if the token is invalid/expired/already used. */
  async getInvitationPreview(token: string): Promise<{ email: string; companyName: string; contactName: string }> {
    const { invitation } = await apiClient.get<{
      invitation: { email: string; companyName: string; contactName: string };
    }>(`/api/auth/brand-invitations/${encodeURIComponent(token)}`);
    return invitation;
  },

  async acceptInvitation(token: string, password: string): Promise<void> {
    await apiClient.post<{ user: BackendUser }>(
      `/api/auth/brand-invitations/${encodeURIComponent(token)}/accept`,
      { password },
    );
  },

  /**
   * Shared by all three roles — one backend route, no role restriction.
   * `currentPassword` is omitted entirely for a Google-only account
   * setting a password for the first time (`Session.hasPassword === false`).
   * On success, every other session for this account is invalidated
   * server-side; this tab's own session is deliberately left alone.
   */
  async changePassword(newPassword: string, currentPassword?: string): Promise<void> {
    await apiClient.post("/api/auth/change-password", { currentPassword, newPassword });
  },
};
