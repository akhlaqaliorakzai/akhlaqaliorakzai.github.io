import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
  CSRF_SECRET: z.string().min(32, "CSRF_SECRET must be at least 32 characters"),
  FRONTEND_ORIGIN: z.string().url("FRONTEND_ORIGIN must be a valid URL"),

  /// Optional, unlike the secrets above — Google sign-in is a feature that
  /// can be absent entirely (see docs/SOCIAL_AUTH_AND_ANALYTICS.md). When
  /// unset, GET /api/auth/providers reports it disabled and POST
  /// /api/auth/google returns a clear 503 rather than the server failing
  /// to start or silently trusting an unconfigured client.
  GOOGLE_CLIENT_ID: z.string().trim().min(1).optional(),

  /// Optional. A free YouTube Data API v3 key (no billing account
  /// required — see docs/PHASE5_CREATOR_DISCOVERY.md). When unset, the
  /// "sync from YouTube" feature is cleanly disabled rather than the
  /// server failing to start.
  YOUTUBE_API_KEY: z.string().trim().min(1).optional(),

  /// Optional, default "local" — selects the payment-evidence storage
  /// backend (see utils/file-storage.ts). "local" keeps files on local
  /// disk, which is what local development and the test suite need, since
  /// neither has (or should require) Netlify credentials. Set to
  /// "netlify-blobs" only in the deployed Netlify Function's own
  /// environment, where Netlify Functions provide no persistent local
  /// filesystem at all — Netlify Blobs (included on every plan, no
  /// separate bill) is used there instead.
  STORAGE_DRIVER: z.enum(["local", "netlify-blobs"]).default("local"),
});

/**
 * Parsed once at startup. Fails loudly (and immediately) if anything
 * required is missing or malformed, instead of surfacing as a confusing
 * runtime error later — e.g. a missing SESSION_SECRET should never silently
 * fall back to something insecure.
 */
function loadEnv() {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    console.error("Invalid environment configuration:");
    for (const issue of result.error.issues) {
      console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
    }
    process.exit(1);
  }
  return result.data;
}

export const env = loadEnv();
export const isProduction = env.NODE_ENV === "production";
export const isTest = env.NODE_ENV === "test";
