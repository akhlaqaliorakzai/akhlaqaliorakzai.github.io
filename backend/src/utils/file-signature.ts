/**
 * Validates a file's *actual* bytes against known magic numbers —
 * deliberately not trusting the client-supplied MIME type or the filename
 * extension, either of which a malicious or careless uploader can set to
 * anything (see docs/PHASE8_BRAND_BILLING.md's evidence-handling notes).
 * Hand-rolled rather than pulling in a dependency: the three signatures
 * this phase needs (JPEG/PNG/PDF) are each a few fixed leading bytes, well
 * within what's reasonable to verify directly.
 */

export type AllowedEvidenceType = "image/jpeg" | "image/png" | "application/pdf";

interface Signature {
  mimeType: AllowedEvidenceType;
  bytes: number[];
}

const SIGNATURES: Signature[] = [
  { mimeType: "image/jpeg", bytes: [0xff, 0xd8, 0xff] },
  { mimeType: "image/png", bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { mimeType: "application/pdf", bytes: [0x25, 0x50, 0x44, 0x46] }, // "%PDF"
];

/** Returns the sniffed MIME type if the buffer's leading bytes match a known-good signature, otherwise null. Never trusts the extension or the client's reported Content-Type. */
export function sniffEvidenceFileType(buffer: Buffer): AllowedEvidenceType | null {
  for (const sig of SIGNATURES) {
    if (buffer.length >= sig.bytes.length && sig.bytes.every((byte, i) => buffer[i] === byte)) {
      return sig.mimeType;
    }
  }
  return null;
}
