/**
 * True only once a creator has both a country/region and at least an X
 * profile link on file — the two pieces of information email/password
 * registration already requires up front, but that a Google-first
 * registration doesn't have yet (see docs/SOCIAL_AUTH_AND_ANALYTICS.md).
 *
 * Used by two call sites: `creators.routes.ts` (`GET`/`PATCH /me`, for the
 * Profile page's completion banner) and `auth.routes.ts` (`GET /me`, which
 * is what the frontend's session object — and therefore `RouteGuard` — is
 * built from). The frontend redirects an incomplete creator session to the
 * profile page from every other `/app/creator/*` route until this is true.
 * A password-registered creator always already satisfies this at
 * account-creation time, so this only ever changes behavior for a
 * Google-first signup.
 */
export function computeOnboardingComplete(
  profile: { countryRegion: string | null },
  socialAccounts: { platform: string }[],
): boolean {
  return Boolean(profile.countryRegion) && socialAccounts.some((account) => account.platform === "X");
}
