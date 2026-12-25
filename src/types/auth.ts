export type Role = "creator" | "brand" | "admin";

export interface Session {
  id: string;
  email: string;
  role: Role;
  /** `creatorProfile.displayName` / `brandProfile.companyName` from the backend's existing `/api/auth/me` response — `null` for Admin (no profile exists) or if a profile genuinely has no name on file. Never fabricated. */
  name: string | null;
  /**
   * `null` for brand/admin (the concept doesn't apply to them). For a
   * creator, mirrors the backend's `computeOnboardingComplete` — true once
   * country/region + an X profile are on file. A password-registered
   * creator always already satisfies this; a Google-first signup doesn't
   * yet. `RouteGuard` redirects an incomplete creator session to the
   * profile page from every other `/app/creator/*` route until this is
   * true — see docs/SOCIAL_AUTH_AND_ANALYTICS.md.
   */
  onboardingComplete: boolean | null;
  /** False only for a Google-only Creator who has never set one — "Set a password" vs. "Change password" in the UI. */
  hasPassword: boolean;
}
