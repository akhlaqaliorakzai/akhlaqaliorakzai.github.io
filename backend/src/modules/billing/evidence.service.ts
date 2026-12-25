import type { Response } from "express";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../middleware/error-handler.js";
import { readEvidenceFile } from "../../utils/file-storage.js";

interface EvidenceFileRef {
  storageKey: string;
  mimeType: string;
  originalName: string;
}

async function streamFile(file: EvidenceFileRef, res: Response): Promise<void> {
  const buffer = await readEvidenceFile(file.storageKey);
  res.setHeader("Content-Type", file.mimeType);
  res.setHeader("X-Content-Type-Options", "nosniff");
  // "attachment", never "inline" — never let a browser execute/render an
  // uploaded file as active content on this app's own origin. The frontend
  // fetches this as a blob and builds its own object URL to preview images,
  // so this header never gets in the way of a real preview UX.
  res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(file.originalName)}"`);
  res.send(buffer);
}

export async function streamEvidenceForAdmin(submissionId: string, res: Response): Promise<void> {
  const submission = await prisma.paymentSubmission.findUnique({
    where: { id: submissionId },
    include: { evidenceFile: { select: { storageKey: true, mimeType: true, originalName: true } } },
  });
  if (!submission) throw new HttpError(404, "Submission not found.");
  await streamFile(submission.evidenceFile, res);
}

/** Brand must own the invoice the submission belongs to — checked here, not inferred from the URL. */
export async function streamEvidenceForBrand(invoiceId: string, submissionId: string, brandId: string, res: Response): Promise<void> {
  const submission = await prisma.paymentSubmission.findUnique({
    where: { id: submissionId },
    include: {
      evidenceFile: { select: { storageKey: true, mimeType: true, originalName: true } },
      invoice: { select: { brandId: true } },
    },
  });
  if (!submission || submission.invoiceId !== invoiceId || submission.invoice.brandId !== brandId) {
    throw new HttpError(404, "Submission not found.");
  }
  await streamFile(submission.evidenceFile, res);
}
