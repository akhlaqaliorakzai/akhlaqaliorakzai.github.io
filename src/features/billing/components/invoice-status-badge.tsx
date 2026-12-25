import { Badge } from "@/components/ui/badge";
import type { EffectiveInvoiceStatus } from "@/types/billing";

const META: Record<EffectiveInvoiceStatus, { label: string; variant: "outline" | "success" | "warning" | "destructive" | "violet" }> = {
  DRAFT: { label: "Draft", variant: "outline" },
  UNPAID: { label: "Unpaid", variant: "warning" },
  PARTIALLY_PAID: { label: "Partially paid", variant: "violet" },
  PAID: { label: "Paid", variant: "success" },
  OVERDUE: { label: "Overdue", variant: "destructive" },
  VOID: { label: "Void", variant: "outline" },
};

export function InvoiceStatusBadge({ status }: { status: EffectiveInvoiceStatus }) {
  const meta = META[status];
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}
