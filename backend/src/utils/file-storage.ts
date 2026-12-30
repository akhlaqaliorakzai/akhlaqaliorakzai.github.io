import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { getStore } from "@netlify/blobs";
import { prisma } from "../db/prisma.js";
import { env } from "../config/env.js";
import { HttpError } from "../middleware/error-handler.js";
import type { AllowedEvidenceType } from "./file-signature.js";

/**
 * Swappable storage for uploaded payment evidence (see
 * docs/PHASE8_BRAND_BILLING.md). Every call site goes through the three
 * functions below, never `fs`/`@netlify/blobs` directly. Two backends exist
 * side by side, selected by `env.STORAGE_DRIVER`:
 *
 * - "local" (default): plain local disk, exactly as before — required for
 *   local development and the test suite, neither of which has (or should
 *   need) Netlify credentials.
 * - "netlify-blobs": Netlify's own object store, via `getStore()` — not
 *   `getDeployStore()`, which is deploy-scoped and would lose every file on
 *   the next deploy. Set only in the deployed Netlify Function's own
 *   environment, where Netlify Functions provide no persistent local
 *   filesystem at all.
 *
 * No paid service either way: Netlify Blobs is included on every Netlify
 * plan, including Free, drawing from the shared credit pool rather than a
 * separate bill.
 */

const STORAGE_ROOT = path.resolve(process.cwd(), "storage", "payment-evidence");
const BLOB_STORE_NAME = "payment-evidence";

const EXTENSION_BY_TYPE: Record<AllowedEvidenceType, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "application/pdf": ".pdf",
};

/**
 * 4 MB, down from a previous 10 MB. Netlify's classic Functions (AWS
 * Lambda-backed) cap a synchronous response at roughly 6 MB, and evidence is
 * always returned as raw binary (see evidence.service.ts's `streamFile`),
 * which Netlify's Lambda-compatibility layer base64-encodes — about a 1.33x
 * inflation. 4 MB * 4/3 ≈ 5.33 MB, safely under 6 MB with headroom left for
 * HTTP headers. Applied identically to the upload limit (brand-billing.routes.ts's
 * multer config imports this same constant), so a file that's rejected on
 * upload could never have been downloadable anyway.
 */
const MAX_EVIDENCE_FILE_BYTES = 4 * 1024 * 1024; // 4 MB

async function ensureStorageRoot(): Promise<void> {
  await mkdir(STORAGE_ROOT, { recursive: true });
}

const STORAGE_KEY_PATTERN = /^[a-f0-9-]+\.(jpg|png|pdf)$/i;

/**
 * Shared shape check for both backends. `storageKey` only ever originates
 * from `saveEvidenceFile` below, but every read still re-validates its shape
 * before touching storage, local or remote — this is what makes path
 * traversal (local driver) or a crafted lookup key (either driver)
 * impossible, not just unlikely.
 */
function assertValidStorageKey(storageKey: string): void {
  if (!STORAGE_KEY_PATTERN.test(storageKey)) {
    throw new HttpError(400, "Invalid file reference.");
  }
}

/** Local-disk-only: resolves the on-disk path and re-confirms it stays inside STORAGE_ROOT. */
function resolveStoragePath(storageKey: string): string {
  assertValidStorageKey(storageKey);
  const resolved = path.resolve(STORAGE_ROOT, storageKey);
  if (path.dirname(resolved) !== STORAGE_ROOT) {
    throw new HttpError(400, "Invalid file reference.");
  }
  return resolved;
}

/**
 * `getStore()`, not `getDeployStore()` — deliberately persistent, site-wide
 * storage. Consistency is left at its default ("eventual"): every
 * `storageKey` is a freshly generated UUID (see `saveEvidenceFile` below),
 * never reused or overwritten, and Netlify's own documentation describes
 * brand-new keys as visible immediately under eventual consistency — only
 * updates/deletes to an *existing* key carry the (up to 60s) propagation
 * delay, and this module never updates or deletes a key once written.
 */
function getEvidenceBlobStore() {
  return getStore(BLOB_STORE_NAME);
}

export { MAX_EVIDENCE_FILE_BYTES };

export async function saveEvidenceFile(input: {
  buffer: Buffer;
  originalName: string;
  mimeType: AllowedEvidenceType;
  uploadedByUserId: string;
}) {
  const storageKey = `${randomUUID()}${EXTENSION_BY_TYPE[input.mimeType]}`;

  if (env.STORAGE_DRIVER === "netlify-blobs") {
    const store = getEvidenceBlobStore();
    // `Buffer` is a view over Node's own (possibly pooled, possibly
    // larger-than-needed) internal ArrayBuffer — slice to the buffer's
    // exact byte range before handing it to @netlify/blobs, whose `set()`
    // type only accepts a standalone ArrayBuffer, Blob, or string, not a
    // Buffer/ArrayBufferView.
    const arrayBuffer = input.buffer.buffer.slice(
      input.buffer.byteOffset,
      input.buffer.byteOffset + input.buffer.byteLength,
    ) as ArrayBuffer;
    await store.set(storageKey, arrayBuffer);
  } else {
    await ensureStorageRoot();
    await writeFile(resolveStoragePath(storageKey), input.buffer, { mode: 0o600 });
  }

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

/**
 * Never silently substitutes empty or fake content for a missing file — a
 * missing object (wrong environment, a legacy record whose bytes were never
 * migrated, etc.) always surfaces as a clear, explicit 404, not a crash and
 * not a 0-byte response.
 */
export async function readEvidenceFile(storageKey: string): Promise<Buffer> {
  assertValidStorageKey(storageKey);

  if (env.STORAGE_DRIVER === "netlify-blobs") {
    const store = getEvidenceBlobStore();
    // @netlify/blobs's own type signature for `type: "arrayBuffer"` claims a
    // non-nullable `Promise<ArrayBuffer>`, but its actual implementation
    // returns `null` on a 404 regardless of `type` (confirmed by reading
    // dist/main.js, not just the .d.ts) — this cast reflects that real
    // runtime behavior rather than the library's own imprecise declared type.
    const data = (await store.get(storageKey, { type: "arrayBuffer" })) as ArrayBuffer | null;
    if (data === null) {
      throw new HttpError(404, "This file is no longer available.");
    }
    return Buffer.from(data);
  }

  try {
    return await readFile(resolveStoragePath(storageKey));
  } catch (err) {
    if (err && typeof err === "object" && "code" in err && err.code === "ENOENT") {
      throw new HttpError(404, "This file is no longer available.");
    }
    throw err;
  }
}
