import argon2 from "argon2";

/**
 * Argon2id is the OWASP-recommended variant (resistant to both GPU
 * cracking and side-channel attacks, unlike argon2i/argon2d alone).
 */
export async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, { type: argon2.argon2id });
}

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    // Malformed/foreign hash (e.g. hashing scheme changed later) — treat as
    // a failed verification, never throw out of an auth check.
    return false;
  }
}
