import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { BrandCampaignForm } from "@/features/campaign-management/components/brand/brand-campaign-form";
import { APP_ROUTES } from "@/constants/app-routes";
import { brandCampaignsService, type CreateBrandCampaignPayload } from "@/services/brand-campaigns.service";
import { ApiError } from "@/services/api-client";

export default function BrandCampaignNewPage() {
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(payload: CreateBrandCampaignPayload) {
    setIsSubmitting(true);
    try {
      const { campaign } = await brandCampaignsService.create(payload);
      toast.success("Draft created");
      navigate(APP_ROUTES.brand.campaignDetail(campaign.id));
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
          Save a draft now and come back to finish it — only the title is required to start. Submit it for the
          Creator League team's review once it's ready.
        </p>
      </div>

      <Card className="max-w-3xl p-6">
        <BrandCampaignForm
          mode="create"
          isSubmitting={isSubmitting}
          onSubmit={(payload) => void handleSubmit(payload as CreateBrandCampaignPayload)}
          submitLabel="Save draft"
        />
      </Card>
    </div>
  );
}
