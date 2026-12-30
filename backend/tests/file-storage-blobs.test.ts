import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAdminDirectly } from "./helpers.js";

/**
 * Covers the "netlify-blobs" storage driver without any real Netlify
 * credentials or network access — @netlify/blobs's `getStore` is mocked
 * entirely, and `env.STORAGE_DRIVER` is overridden just for this file (every
 * other field, including DATABASE_URL/NODE_ENV, passes through to the real
 * parsed env — see the spread below — so tests/setup.ts's own `isTest` guard
 * and database reset still operate against the real test database exactly
 * as in every other test file).
 */
const mockSet = vi.hoisted(() => vi.fn());
const mockGet = vi.hoisted(() => vi.fn());
const mockGetStore = vi.hoisted(() => vi.fn(() => ({ set: mockSet, get: mockGet })));

vi.mock("@netlify/blobs", () => ({
  getStore: mockGetStore,
}));

vi.mock("../src/config/env.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/config/env.js")>();
  return { ...actual, env: { ...actual.env, STORAGE_DRIVER: "netlify-blobs" as const } };
});

const { readEvidenceFile, saveEvidenceFile } = await import("../src/utils/file-storage.js");

beforeEach(() => {
  mockSet.mockReset().mockResolvedValue(undefined);
  mockGet.mockReset();
  mockGetStore.mockClear();
});

describe("file-storage: netlify-blobs driver", () => {
  it("writes the exact bytes to the site-wide 'payment-evidence' store", async () => {
    const admin = await createAdminDirectly();
    const buffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);

    const file = await saveEvidenceFile({
      buffer,
      originalName: "receipt.png",
      mimeType: "image/png",
      uploadedByUserId: admin.userId,
    });

    expect(mockGetStore).toHaveBeenCalledWith("payment-evidence");
    expect(mockSet).toHaveBeenCalledTimes(1);
    const [writtenKey, writtenData] = mockSet.mock.calls[0];
    expect(writtenKey).toBe(file.storageKey);
    expect(Buffer.from(writtenData as ArrayBuffer).equals(buffer)).toBe(true);
  });

  it("still creates the UploadedFile database record exactly as the local driver does", async () => {
    const admin = await createAdminDirectly();
    const buffer = Buffer.from("%PDF-1.4\ntest");

    const file = await saveEvidenceFile({
      buffer,
      originalName: "receipt.pdf",
      mimeType: "application/pdf",
      uploadedByUserId: admin.userId,
    });

    expect(file.storageKey).toMatch(/^[0-9a-f-]+\.pdf$/i);
    expect(file.sizeBytes).toBe(buffer.length);
    expect(file.uploadedByUserId).toBe(admin.userId);
  });

  it("converts the store's ArrayBuffer response back into an equal Buffer", async () => {
    const original = Buffer.from([0xff, 0xd8, 0xff, 9, 9, 9]);
    const arrayBuffer = original.buffer.slice(original.byteOffset, original.byteOffset + original.byteLength);
    mockGet.mockResolvedValueOnce(arrayBuffer);

    const key = `${randomUUID()}.jpg`;
    const result = await readEvidenceFile(key);

    expect(mockGet).toHaveBeenCalledWith(key, { type: "arrayBuffer" });
    expect(result.equals(original)).toBe(true);
  });

  it("throws a clear 404 — not a crash or fake content — when the store returns null for a missing key", async () => {
    mockGet.mockResolvedValueOnce(null);
    const key = `${randomUUID()}.jpg`;

    await expect(readEvidenceFile(key)).rejects.toMatchObject({
      status: 404,
      message: expect.stringMatching(/no longer available/i),
    });
  });

  it("rejects a malformed storage key before ever calling the store", async () => {
    await expect(readEvidenceFile("not-a-valid-key.txt")).rejects.toMatchObject({ status: 400 });
    expect(mockGet).not.toHaveBeenCalled();
  });
});
