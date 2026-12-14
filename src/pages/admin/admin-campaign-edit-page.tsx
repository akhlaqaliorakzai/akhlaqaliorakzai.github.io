import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { PageLoader } from "@/components/shared/page-loader";
import { CampaignForm } from "@/features/campaign-management/components/campaign-form";
import { APP_ROUTES } from "@/constants/app-routes";
import { adminCampaignsService, type UpdateCampaignPayload } from "@/services/admin-campaigns.service";
import { ApiError } from "@/services/api-client";
import type { Campaign } from "@/types/campaign-management";

export default function AdminCampaignEditPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!id) return;
    adminCampaignsService.get(id).then((res) => setCampaign(res.campaign));
  }, [id]);

  async function handleSubmit(payload: UpdateCampaignPayload) {
    if (!id) return;
    setIsSubmitting(true);
    try {
      await adminCampaignsService.update(id, payload);
      toast.success("Campaign updated");
      navigate(APP_ROUTES.admin.campaignDetail(id));
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't update campaign", { description: message });
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!campaign) return <PageLoader />;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Edit campaign</h1>
        <p className="mt-1 text-sm text-muted-foreground">{campaign.title}</p>
      </div>

      <Card className="max-w-3xl p-6">
        <CampaignForm
          mode="edit"
          initialCampaign={campaign}
          isSubmitting={isSubmitting}
          onSubmit={(payload) => void handleSubmit(payload as UpdateCampaignPayload)}
          submitLabel="Save changes"
        />
      </Card>
    </div>
  );
}
