import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { AdminInvoiceForm } from "@/features/billing/components/admin-invoice-form";
import { APP_ROUTES } from "@/constants/app-routes";
import { adminBillingService, type CreateInvoicePayload } from "@/services/admin-billing.service";
import { ApiError } from "@/services/api-client";

export default function AdminBillingNewPage() {
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(payload: CreateInvoicePayload) {
    setIsSubmitting(true);
    try {
      const { invoice } = await adminBillingService.create(payload);
      toast.success("Draft invoice created");
      navigate(APP_ROUTES.admin.billingInvoiceDetail(invoice.id));
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't create invoice", { description: message });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">New invoice</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Saved as a draft first — the brand won't see it until you issue it from the invoice page.
        </p>
      </div>

      <Card className="max-w-3xl p-6">
        <AdminInvoiceForm isSubmitting={isSubmitting} onSubmit={(payload) => void handleSubmit(payload)} />
      </Card>
    </div>
  );
}
