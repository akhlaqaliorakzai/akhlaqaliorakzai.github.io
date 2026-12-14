import { createHash, randomBytes } from "node:crypto";

/**
 * Used for invitation tokens: high-entropy random value, never stored raw.
 * SHA-256 (not Argon2) is appropriate here — this isn't a low-entropy
 * human-chosen secret like a password, it's a 256-bit random value, so a
 * fast cryptographic hash is sufficient to prevent a stolen DB dump from
 * yielding usable tokens.
 */
export function generateRawToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}
