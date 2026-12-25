import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../middleware/error-handler.js";
import { writeAuditLog } from "../../utils/audit.js";
import { createNotification, notifyAdmins } from "../../utils/notifications.js";
import { saveEvidenceFile } from "../../utils/file-storage.js";
import { sniffEvidenceFileType } from "../../utils/file-signature.js";
import { canAcceptPayment, computeStatusFromPaid, formatMoneyCents } from "./invoice-lifecycle.js";
import type {
  ListSubmissionsQuery,
  RecordDirectPaymentInput,
  RejectSubmissionInput,
  SubmitPaymentProofInput,
  VerifySubmissionInput,
} from "./billing.schemas.js";

const SUBMISSION_INCLUDE = {
  invoice: { select: { id: true, invoiceNumber: true, currency: true, brandId: true, brand: { select: { companyName: true } } } },
  evidenceFile: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } },
  submittedBy: { select: { email: true } },
  reviewedBy: { select: { email: true } },
};

/** Brand's own evidence upload against one of their own invoices — ownership of `invoiceId` is checked here (never trust it merely because the URL contains it), and the file's actual bytes are sniffed before anything is written to disk. */
export async function submitPaymentProof(
  input: SubmitPaymentProofInput,
  file: { buffer: Buffer; originalName: string },
  brandId: string,
  actorUserId: string,
) {
  const invoice = await prisma.invoice.findUnique({ where: { id: input.invoiceId } });
  if (!invoice || invoice.brandId !== brandId || invoice.status === "DRAFT") {
    throw new HttpError(404, "Invoice not found.");
  }
  if (!canAcceptPayment(invoice.status)) {
    throw new HttpError(409, "This invoice is not currently accepting payment submissions.");
  }
  if (input.currency !== invoice.currency) {
    throw new HttpError(400, `This invoice is billed in ${invoice.currency} — submit the amount in that currency.`);
  }

  const sniffed = sniffEvidenceFileType(file.buffer);
  if (!sniffed) {
    throw new HttpError(400, "Unsupported or unrecognized file. Upload a JPG, PNG, or PDF.");
  }

  const evidenceFile = await saveEvidenceFile({
    buffer: file.buffer,
    originalName: file.originalName,
    mimeType: sniffed,
    uploadedByUserId: actorUserId,
  });

  const submission = await prisma.paymentSubmission.create({
    data: {
      invoiceId: input.invoiceId,
      submittedByUserId: actorUserId,
      amountCents: input.amountCents,
      currency: input.currency,
      claimedTransactionDate: input.claimedTransactionDate,
      paymentMethod: input.paymentMethod,
      transactionReference: input.transactionReference,
      brandNotes: input.brandNotes,
      evidenceFileId: evidenceFile.id,
    },
    include: SUBMISSION_INCLUDE,
  });

  await writeAuditLog({
    actorUserId,
    action: "PAYMENT_SUBMISSION_CREATED",
    targetType: "PaymentSubmission",
    targetId: submission.id,
    metadata: { invoiceId: input.invoiceId, amountCents: input.amountCents, currency: input.currency },
  });

  // `targetType: "Invoice"` (not "PaymentSubmission") is deliberate — the
  // admin invoice-detail page already renders every submission against
  // that invoice (see AdminBillingSubmissionsPanel's `invoiceId` prop),
  // and there is no single-submission-by-id admin route to resolve a bare
  // PaymentSubmission id to anything on its own. `input.invoiceId` is
  // already in scope here, so this points at an existing, immediately
  // useful destination instead of an unresolvable one.
  await notifyAdmins({
    type: "PAYMENT_SUBMISSION_CREATED",
    title: "New payment proof submitted",
    body: `${invoice.invoiceNumber} — ${formatMoneyCents(input.amountCents, input.currency)}`,
    targetType: "Invoice",
    targetId: input.invoiceId,
  });

  return submission;
}

export async function markSubmissionUnderReview(submissionId: string, actorUserId: string) {
  const submission = await prisma.paymentSubmission.findUnique({ where: { id: submissionId } });
  if (!submission) throw new HttpError(404, "Submission not found.");
  if (submission.status !== "SUBMITTED") {
    throw new HttpError(409, "Only a newly submitted proof can be marked under review.");
  }

  const updated = await prisma.paymentSubmission.update({
    where: { id: submissionId },
    data: { status: "UNDER_REVIEW", reviewedByUserId: actorUserId },
    include: SUBMISSION_INCLUDE,
  });

  await writeAuditLog({
    actorUserId,
    action: "PAYMENT_SUBMISSION_REVIEWED",
    targetType: "PaymentSubmission",
    targetId: submissionId,
    metadata: { action: "UNDER_REVIEW" },
  });

  return updated;
}

/** A rejected submission's evidence and record are preserved untouched — only `status`/`adminNotes`/reviewer fields change, and nothing here ever creates or touches an `IncomingPayment`, so the invoice's paid amount is provably unaffected. */
export async function rejectSubmission(submissionId: string, input: RejectSubmissionInput, actorUserId: string) {
  const submission = await prisma.paymentSubmission.findUnique({
    where: { id: submissionId },
    include: { invoice: { include: { brand: true } } },
  });
  if (!submission) throw new HttpError(404, "Submission not found.");
  if (submission.status === "VERIFIED" || submission.status === "REJECTED") {
    throw new HttpError(409, "This submission has already been decided.");
  }

  const updated = await prisma.paymentSubmission.update({
    where: { id: submissionId },
    data: { status: "REJECTED", adminNotes: input.adminNotes, reviewedByUserId: actorUserId, reviewedAt: new Date() },
    include: SUBMISSION_INCLUDE,
  });

  await writeAuditLog({
    actorUserId,
    action: "PAYMENT_REJECTED",
    targetType: "PaymentSubmission",
    targetId: submissionId,
    metadata: { reason: input.adminNotes },
  });

  // Same reasoning as `submitPaymentProof`'s notification above, and
  // matches `verifySubmission`'s own sibling notification a few functions
  // down — the Brand's invoice-detail page already shows this submission
  // (rejected status and `adminNotes` included) via `BrandSubmissionHistory`,
  // and there is no single-submission-by-id Brand route either.
  await createNotification({
    userId: submission.invoice.brand.userId,
    type: "PAYMENT_REJECTED",
    title: "Payment proof rejected",
    body: `${submission.invoice.invoiceNumber} — ${input.adminNotes}`,
    targetType: "Invoice",
    targetId: submission.invoiceId,
  });

  return updated;
}

/**
 * The one function that turns a Brand's claim into a confirmed payment.
 * Everything happens inside a single transaction: create the
 * `IncomingPayment`, mark the submission VERIFIED, recompute the invoice's
 * real paid total from a fresh aggregate (never incremented in place, to
 * avoid any drift), and persist the invoice's recalculated status. A
 * second concurrent call for the same submission hits
 * `IncomingPayment.submissionId`'s unique constraint and is turned into a
 * clean 409 — the real, DB-level duplicate-prevention guarantee, not just
 * an application-level check.
 */
export async function verifySubmission(submissionId: string, input: VerifySubmissionInput, actorUserId: string) {
  const submission = await prisma.paymentSubmission.findUnique({
    where: { id: submissionId },
    include: { invoice: { include: { brand: true } } },
  });
  if (!submission) throw new HttpError(404, "Submission not found.");
  if (submission.status === "VERIFIED") throw new HttpError(409, "This submission has already been verified.");
  if (submission.status === "REJECTED") {
    throw new HttpError(409, "A rejected submission cannot be verified — ask the brand to submit again.");
  }
  if (!canAcceptPayment(submission.invoice.status)) {
    throw new HttpError(409, "This invoice is no longer eligible to receive payments.");
  }

  const amountCents = input.amountCents ?? submission.amountCents;
  const currency = input.currency ?? submission.currency;
  if (currency !== submission.invoice.currency) {
    throw new HttpError(400, `This invoice is billed in ${submission.invoice.currency}.`);
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const fresh = await tx.paymentSubmission.findUniqueOrThrow({ where: { id: submissionId } });
      if (fresh.status === "VERIFIED") throw new HttpError(409, "This submission has already been verified.");

      const payment = await tx.incomingPayment.create({
        data: {
          invoiceId: submission.invoiceId,
          submissionId: submission.id,
          amountCents,
          currency,
          receivedAt: input.receivedAt ?? submission.claimedTransactionDate,
          paymentMethod: input.paymentMethod ?? submission.paymentMethod,
          transactionReference: input.transactionReference ?? submission.transactionReference,
          recordedDirectly: false,
          verifiedByUserId: actorUserId,
        },
      });

      await tx.paymentSubmission.update({
        where: { id: submissionId },
        data: {
          status: "VERIFIED",
          adminNotes: input.adminNotes ?? fresh.adminNotes,
          reviewedByUserId: actorUserId,
          reviewedAt: new Date(),
        },
      });

      const sum = await tx.incomingPayment.aggregate({
        where: { invoiceId: submission.invoiceId },
        _sum: { amountCents: true },
      });
      const newStatus = computeStatusFromPaid(submission.invoice.totalAmountCents, sum._sum.amountCents ?? 0);
      await tx.invoice.update({ where: { id: submission.invoiceId }, data: { status: newStatus } });

      return payment;
    });

    await writeAuditLog({
      actorUserId,
      action: "PAYMENT_VERIFIED",
      targetType: "IncomingPayment",
      targetId: result.id,
      metadata: { invoiceId: submission.invoiceId, submissionId, amountCents, currency, recordedDirectly: false },
    });

    await createNotification({
      userId: submission.invoice.brand.userId,
      type: "PAYMENT_VERIFIED",
      title: "Payment verified",
      body: `${submission.invoice.invoiceNumber} — ${formatMoneyCents(amountCents, currency)}`,
      targetType: "Invoice",
      targetId: submission.invoiceId,
    });

    return result;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new HttpError(409, "This submission has already been verified.");
    }
    throw err;
  }
}

/** Admin recording money received with no prior Brand submission at all (e.g. a transfer that arrived without ever being uploaded as evidence) — `recordedDirectly: true` keeps this honestly distinguishable from a brand-submitted, admin-verified payment everywhere it's displayed. */
export async function recordDirectPayment(input: RecordDirectPaymentInput, actorUserId: string) {
  const invoice = await prisma.invoice.findUnique({ where: { id: input.invoiceId }, include: { brand: true } });
  if (!invoice) throw new HttpError(404, "Invoice not found.");
  if (!canAcceptPayment(invoice.status)) {
    throw new HttpError(409, "This invoice is not currently eligible to receive payments.");
  }
  if (input.currency !== invoice.currency) {
    throw new HttpError(400, `This invoice is billed in ${invoice.currency}.`);
  }

  const result = await prisma.$transaction(async (tx) => {
    const payment = await tx.incomingPayment.create({
      data: {
        invoiceId: input.invoiceId,
        amountCents: input.amountCents,
        currency: input.currency,
        receivedAt: input.receivedAt,
        paymentMethod: input.paymentMethod,
        transactionReference: input.transactionReference,
        recordedDirectly: true,
        verifiedByUserId: actorUserId,
      },
    });

    const sum = await tx.incomingPayment.aggregate({
      where: { invoiceId: input.invoiceId },
      _sum: { amountCents: true },
    });
    const newStatus = computeStatusFromPaid(invoice.totalAmountCents, sum._sum.amountCents ?? 0);
    await tx.invoice.update({ where: { id: input.invoiceId }, data: { status: newStatus } });

    return payment;
  });

  await writeAuditLog({
    actorUserId,
    action: "PAYMENT_VERIFIED",
    targetType: "IncomingPayment",
    targetId: result.id,
    metadata: { invoiceId: input.invoiceId, amountCents: input.amountCents, currency: input.currency, recordedDirectly: true },
  });

  await createNotification({
    userId: invoice.brand.userId,
    type: "PAYMENT_VERIFIED",
    title: "Payment recorded",
    body: `${invoice.invoiceNumber} — ${formatMoneyCents(input.amountCents, input.currency)}`,
    targetType: "Invoice",
    targetId: input.invoiceId,
  });

  return result;
}

export async function listSubmissionsForAdmin(filters: ListSubmissionsQuery) {
  const where: Prisma.PaymentSubmissionWhereInput = {
    ...(filters.invoiceId ? { invoiceId: filters.invoiceId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.brandId ? { invoice: { brandId: filters.brandId } } : {}),
  };

  const [items, total] = await prisma.$transaction([
    prisma.paymentSubmission.findMany({
      where,
      include: SUBMISSION_INCLUDE,
      orderBy: { submittedAt: "desc" },
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
    }),
    prisma.paymentSubmission.count({ where }),
  ]);

  return {
    items,
    page: filters.page,
    pageSize: filters.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
  };
}

/** Brand's own submissions for one of their own invoices — ownership of `invoiceId` must already have been checked by the caller (see brand-billing.routes.ts). */
export async function listSubmissionsForInvoice(invoiceId: string) {
  return prisma.paymentSubmission.findMany({
    where: { invoiceId },
    include: SUBMISSION_INCLUDE,
    orderBy: { submittedAt: "desc" },
  });
}
