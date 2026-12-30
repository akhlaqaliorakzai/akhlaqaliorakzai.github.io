import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createAdminDirectly } from "./helpers.js";
import { MAX_EVIDENCE_FILE_BYTES, readEvidenceFile, saveEvidenceFile } from "../src/utils/file-storage.js";

/**
 * Exercises file-storage.ts directly against the "local" driver — the
 * default (`STORAGE_DRIVER` unset in .env.test), exactly what local
 * development and this very test suite rely on. The "netlify-blobs" driver
 * is covered separately in file-storage-blobs.test.ts, which mocks
 * @netlify/blobs so no real Netlify credentials are ever needed here either.
 */
describe("file-storage: local driver", () => {
  it("reports the reassessed 4 MB limit", () => {
    expect(MAX_EVIDENCE_FILE_BYTES).toBe(4 * 1024 * 1024);
  });

  it("round-trips a saved file's exact bytes", async () => {
    const admin = await createAdminDirectly();
    const buffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

    const file = await saveEvidenceFile({
      buffer,
      originalName: "receipt.png",
      mimeType: "image/png",
      uploadedByUserId: admin.userId,
    });

    const readBack = await readEvidenceFile(file.storageKey);
    expect(readBack.equals(buffer)).toBe(true);
  });

  it("generates a storage key with a UUID body and the extension matching the mime type", async () => {
    const admin = await createAdminDirectly();
    const file = await saveEvidenceFile({
      buffer: Buffer.from("%PDF-1.4\ntest"),
      originalName: "receipt.pdf",
      mimeType: "application/pdf",
      uploadedByUserId: admin.userId,
    });

    expect(file.storageKey).toMatch(/^[0-9a-f-]+\.pdf$/i);
  });

  it("persists sizeBytes/mimeType/originalName/uploadedByUserId on the UploadedFile record", async () => {
    const admin = await createAdminDirectly();
    const buffer = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]);
    const file = await saveEvidenceFile({
      buffer,
      originalName: "my-receipt.jpg",
      mimeType: "image/jpeg",
      uploadedByUserId: admin.userId,
    });

    expect(file.sizeBytes).toBe(buffer.length);
    expect(file.mimeType).toBe("image/jpeg");
    expect(file.originalName).toBe("my-receipt.jpg");
    expect(file.uploadedByUserId).toBe(admin.userId);
  });

  it("rejects a malformed storage key with a 400, never touching the filesystem", async () => {
    await expect(readEvidenceFile("../../etc/passwd")).rejects.toMatchObject({ status: 400 });
  });

  it("rejects a storage key with a disallowed extension", async () => {
    await expect(readEvidenceFile(`${randomUUID()}.exe`)).rejects.toMatchObject({ status: 400 });
  });

  it("returns a clear 404 — not a raw filesystem crash — when a validly-shaped key has no file on disk", async () => {
    // A key that matches the UUID+extension shape exactly (so it passes
    // validation) but was never actually written — simulates a DB row whose
    // file isn't available in the current environment (see the "existing
    // records" handling in the Netlify Blobs assessment).
    const neverWrittenKey = `${randomUUID()}.png`;

    await expect(readEvidenceFile(neverWrittenKey)).rejects.toMatchObject({
      status: 404,
      message: expect.stringMatching(/no longer available/i),
    });
  });
});
