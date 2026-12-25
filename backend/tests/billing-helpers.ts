import { prisma } from "../src/db/prisma.js";

export const VALID_JPEG_BUFFER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
export const VALID_PNG_BUFFER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
export const VALID_PDF_BUFFER = Buffer.from("%PDF-1.4\n% test fixture pdf, not a real document\n");
export const INVALID_FILE_BUFFER = Buffer.from("this is plain text, not a jpg/png/pdf at all");

export async function createIssuedInvoiceDirectly(
  brandProfileId: string,
  adminUserId: string,
  overrides: { totalAmountCents?: number; currency?: string; dueDate?: Date | null; campaignId?: string } = {},
) {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return prisma.invoice.create({
    data: {
      invoiceNumber: `INV-TEST-${suffix}`,
      brandId: brandProfileId,
      createdByUserId: adminUserId,
      campaignId: overrides.campaignId,
      currency: overrides.currency ?? "USD",
      totalAmountCents: overrides.totalAmountCents ?? 100_000,
      status: "UNPAID",
      issuedAt: new Date(),
      issueDate: new Date(),
      dueDate: overrides.dueDate !== undefined ? overrides.dueDate : null,
    },
  });
}

export async function createDraftInvoiceDirectly(brandProfileId: string, adminUserId: string) {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return prisma.invoice.create({
    data: {
      invoiceNumber: `INV-TEST-DRAFT-${suffix}`,
      brandId: brandProfileId,
      createdByUserId: adminUserId,
      currency: "USD",
      totalAmountCents: 50_000,
      status: "DRAFT",
    },
  });
}
