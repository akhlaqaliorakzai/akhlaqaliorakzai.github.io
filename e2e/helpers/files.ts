/**
 * Tiny, locally-generated synthetic file buffers for evidence-upload
 * testing (E2E Task 3, Phase J). Never real personal financial documents.
 * Only the leading magic bytes matter for the backend's signature sniff
 * (backend/src/utils/file-signature.ts) — these aren't valid renderable
 * images/PDFs, just correctly-signed byte sequences for exercising the
 * upload/validation pipeline itself.
 */

export function validPngBuffer(sizeBytes = 2048): Buffer {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([signature, Buffer.alloc(Math.max(0, sizeBytes - signature.length), 0x00)]);
}

export function validJpegBuffer(sizeBytes = 2048): Buffer {
  const signature = Buffer.from([0xff, 0xd8, 0xff]);
  const body = Buffer.alloc(Math.max(0, sizeBytes - signature.length - 2), 0x00);
  const eoi = Buffer.from([0xff, 0xd9]);
  return Buffer.concat([signature, body, eoi]);
}

export function validPdfBuffer(sizeBytes = 2048): Buffer {
  const header = Buffer.from("%PDF-1.4\n");
  const footer = Buffer.from("\n%%EOF");
  const body = Buffer.alloc(Math.max(0, sizeBytes - header.length - footer.length), 0x20);
  return Buffer.concat([header, body, footer]);
}

/** Plain text content with a `.jpg`-style name — wrong signature entirely. */
export function wrongSignatureBuffer(): Buffer {
  return Buffer.from("This is not actually a JPEG, PNG, or PDF file — plain text only.");
}

export function emptyBuffer(): Buffer {
  return Buffer.alloc(0);
}

/** Bigger than MAX_EVIDENCE_FILE_BYTES (10MB) — generated at test-run time, never committed. */
export function oversizedBuffer(): Buffer {
  return validPdfBuffer(11 * 1024 * 1024);
}
