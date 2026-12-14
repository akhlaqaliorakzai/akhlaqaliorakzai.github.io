import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { CampaignForm } from "@/features/campaign-management/components/campaign-form";
import { APP_ROUTES } from "@/constants/app-routes";
import { adminCampaignsService, type CreateCampaignPayload } from "@/services/admin-campaigns.service";
import { ApiError } from "@/services/api-client";

export default function AdminCampaignNewPage() {
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(payload: CreateCampaignPayload) {
    setIsSubmitting(true);
    try {
      const { campaign } = await adminCampaignsService.create(payload);
      toast.success("Campaign created");
      navigate(APP_ROUTES.admin.campaignDetail(campaign.id));
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't create campaign", { description: message });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">New campaign</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Campaigns are created in Draft by default — publish when you're ready for creators to see it.
        </p>
      </div>

      <Card className="max-w-3xl p-6">
        <CampaignForm
          mode="create"
          isSubmitting={isSubmitting}
          onSubmit={(payload) => void handleSubmit(payload as CreateCampaignPayload)}
          submitLabel="Create campaign"
        />
      </Card>
    </div>
  );
}
