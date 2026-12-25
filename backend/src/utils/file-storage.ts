import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "../db/prisma.js";
import { HttpError } from "../middleware/error-handler.js";
import type { AllowedEvidenceType } from "./file-signature.js";

/**
 * Local-disk storage for uploaded payment evidence (see
 * docs/PHASE8_BRAND_BILLING.md). Deliberately a small, swappable module —
 * every call site goes through these three functions, never `fs` directly
 * — so a future move to private object storage (S3-compatible, etc.) only
 * touches this one file. No paid service is used here; this is plain local
 * disk, outside any path Express ever serves statically (`app.ts` never
 * calls `express.static` on this directory, or at all).
 */

const STORAGE_ROOT = path.resolve(process.cwd(), "storage", "payment-evidence");

const EXTENSION_BY_TYPE: Record<AllowedEvidenceType, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "application/pdf": ".pdf",
};

const MAX_EVIDENCE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

async function ensureStorageRoot(): Promise<void> {
  await mkdir(STORAGE_ROOT, { recursive: true });
}

/** `storageKey` is always server-generated (randomUUID + a type-derived extension, never anything from the client) — this is what makes path traversal via a crafted filename impossible, not just unlikely. */
function resolveStoragePath(storageKey: string): string {
  if (!/^[a-f0-9-]+\.(jpg|png|pdf)$/i.test(storageKey)) {
    // Defense in depth: storageKey only ever originates from
    // saveEvidenceFile below, but every read still re-validates its shape
    // before touching the filesystem.
    throw new HttpError(400, "Invalid file reference.");
  }
  const resolved = path.resolve(STORAGE_ROOT, storageKey);
  if (path.dirname(resolved) !== STORAGE_ROOT) {
    throw new HttpError(400, "Invalid file reference.");
  }
  return resolved;
}

export { MAX_EVIDENCE_FILE_BYTES };

export async function saveEvidenceFile(input: {
  buffer: Buffer;
  originalName: string;
  mimeType: AllowedEvidenceType;
  uploadedByUserId: string;
}) {
  await ensureStorageRoot();

  const storageKey = `${randomUUID()}${EXTENSION_BY_TYPE[input.mimeType]}`;
  await writeFile(resolveStoragePath(storageKey), input.buffer, { mode: 0o600 });

  return prisma.uploadedFile.create({
    data: {
      storageKey,
      originalName: input.originalName,
      mimeType: input.mimeType,
      sizeBytes: input.buffer.length,
      uploadedByUserId: input.uploadedByUserId,
    },
  });
}

export async function readEvidenceFile(storageKey: string): Promise<Buffer> {
  return readFile(resolveStoragePath(storageKey));
}
