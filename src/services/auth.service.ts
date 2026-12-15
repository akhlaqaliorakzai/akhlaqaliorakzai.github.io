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

function toSession(user: BackendUser): Session {
  return { id: user.id, email: user.email, role: ROLE_FROM_BACKEND[user.role] };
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
 */
export const authService = {
  async register(input: RegisterCreatorInput): Promise<Session> {
    const { user } = await apiClient.post<{ user: BackendUser }>("/api/auth/register", input);
    return toSession(user);
  },

  async login(email: string, password: string): Promise<Session> {
    const { user } = await apiClient.post<{ user: BackendUser }>("/api/auth/login", {
      email,
      password,
    });
    return toSession(user);
  },

  /**
   * Sends the raw Google ID token to the backend, which independently
   * verifies its signature/audience/issuer/expiry/email-verified claim
   * (see backend/src/modules/auth/google.service.ts) before ever trusting
   * anything about who this is — this call never sends or trusts any
   * identity field the frontend itself extracted from the token.
   */
  async google(idToken: string): Promise<Session> {
    const { user } = await apiClient.post<{ user: BackendUser }>("/api/auth/google", { idToken });
    return toSession(user);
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
    const { user } = await apiClient.get<{ user: BackendUser }>("/api/auth/me");
    return toSession(user);
  },

  /** Throws ApiError(400) if the token is invalid/expired/already used. */
  async getInvitationPreview(token: string): Promise<{ email: string; companyName: string; contactName: string }> {
    const { invitation } = await apiClient.get<{
      invitation: { email: string; companyName: string; contactName: string };
    }>(`/api/auth/brand-invitations/${encodeURIComponent(token)}`);
    return invitation;
  },

  async acceptInvitation(token: string, password: string): Promise<Session> {
    const { user } = await apiClient.post<{ user: BackendUser }>(
      `/api/auth/brand-invitations/${encodeURIComponent(token)}/accept`,
      { password },
    );
    return toSession(user);
  },
};
