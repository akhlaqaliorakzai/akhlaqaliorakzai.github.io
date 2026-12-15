import { randomInt } from "node:crypto";

// Excludes visually ambiguous characters (0/O, 1/I/L) since this is meant
// to be read aloud or typed by hand, unlike the invitation tokens in
// tokens.ts (which are never typed, only clicked).
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generateReferralCode(length = 8): string {
  let code = "";
  for (let i = 0; i < length; i++) {
    code += ALPHABET[randomInt(ALPHABET.length)];
  }
  return code;
}
