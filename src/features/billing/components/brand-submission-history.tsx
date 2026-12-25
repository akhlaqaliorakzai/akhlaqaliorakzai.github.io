import { EmptyState } from "@/components/shared/empty-state";
import { Card } from "@/components/ui/card";
import { FileCheck2 } from "lucide-react";
import { PaymentSubmissionStatusBadge } from "./payment-submission-status-badge";
import { EvidenceViewButton } from "./evidence-view-button";
import { brandBillingService } from "@/services/brand-billing.service";
import type { PaymentSubmission } from "@/types/billing";
import { formatCents, formatDate } from "@/utils/format";

export function BrandSubmissionHistory({ invoiceId, submissions }: { invoiceId: string; submissions: PaymentSubmission[] }) {
  if (submissions.length === 0) {
    return (
      <EmptyState icon={FileCheck2} title="No payment proof submitted yet" description="Submit a receipt once you've made the transfer." />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {submissions.map((s) => (
        <Card key={s.id} className="flex flex-col gap-2 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">
              {formatCents(s.amountCents, s.currency)} · {formatDate(s.claimedTransactionDate)}
            </p>
            <PaymentSubmissionStatusBadge status={s.status} />
          </div>
          <p className="text-xs text-muted-foreground">
            {s.paymentMethod}
            {s.transactionReference && ` · Ref: ${s.transactionReference}`} · Submitted {formatDate(s.submittedAt)}
          </p>
          {s.brandNotes && <p className="text-sm text-muted-foreground">"{s.brandNotes}"</p>}
          <EvidenceViewButton fetchEvidence={() => brandBillingService.fetchEvidence(invoiceId, s.id)} />
          {s.status === "REJECTED" && s.adminNotes && (
            <p className="rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">Rejected: {s.adminNotes}</p>
          )}
        </Card>
      ))}
    </div>
  );
}
