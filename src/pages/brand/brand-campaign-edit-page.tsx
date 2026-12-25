import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { toast } from "sonner";
import { AlertCircle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { PageLoader } from "@/components/shared/page-loader";
import { BrandCampaignForm } from "@/features/campaign-management/components/brand/brand-campaign-form";
import { APP_ROUTES } from "@/constants/app-routes";
import { brandCampaignsService, type UpdateBrandCampaignPayload } from "@/services/brand-campaigns.service";
import { ApiError } from "@/services/api-client";
import type { Campaign } from "@/types/campaign-management";

export default function BrandCampaignEditPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [campaign, setCampaign] = useState<Campaign | undefined>(undefined);
  const [notFound, setNotFound] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function load(isRetry = false) {
    if (!id) return;
    const requestId = ++requestIdRef.current;
    if (isRetry) {
      setIsRetrying(true);
    } else {
      // A fresh (non-retry) load only ever happens when `id` itself changed
      // — clear any error state left over from whatever campaign was
      // previously loaded, so the loading UI takes over instead of
      // incorrectly showing the previous id's "not found"/error state.
      setNotFound(false);
      setHasError(false);
    }
    brandCampaignsService
      .get(id)
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setCampaign(res.campaign);
        setNotFound(false);
        setHasError(false);
      })
      .catch((err) => {
        if (requestId !== requestIdRef.current) return;
        // A genuine 404 (the campaign doesn't exist, or belongs to another
        // brand) is a dead end, never retry-able. Any other failure
        // (network blip, 500) is.
        if (err instanceof ApiError && err.status === 404) setNotFound(true);
        else setHasError(true);
      })
      .finally(() => {
        if (requestId !== requestIdRef.current) return;
        if (isRetry) setIsRetrying(false);
      });
  }

  useEffect(() => {
    load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function handleSubmit(payload: UpdateBrandCampaignPayload) {
    if (!id) return;
    setIsSubmitting(true);
    try {
      await brandCampaignsService.update(id, payload);
      toast.success("Campaign updated");
      navigate(APP_ROUTES.brand.campaignDetail(id));
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't update campaign", { description: message });
    } finally {
      setIsSubmitting(false);
    }
  }

  if (hasError && !campaign) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Couldn't load this campaign"
        description="Something went wrong reaching the server. Check your connection and try again."
        actionLabel="Retry"
        onAction={() => load(true)}
        isActionLoading={isRetrying}
      />
    );
  }

  if (notFound) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-center">
        <h1 className="text-xl font-semibold">Campaign not found</h1>
        <Link to={APP_ROUTES.brand.campaigns} className="text-sm text-accent-violet hover:underline">
          Back to campaigns
        </Link>
      </div>
    );
  }

  if (!campaign) return <PageLoader />;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Edit campaign</h1>
        <p className="mt-1 text-sm text-muted-foreground">{campaign.title}</p>
      </div>

      <Card className="max-w-3xl p-6">
        <BrandCampaignForm
          key={campaign.id}
          mode="edit"
          initialCampaign={campaign}
          isSubmitting={isSubmitting}
          onSubmit={(payload) => void handleSubmit(payload as UpdateBrandCampaignPayload)}
          submitLabel="Save changes"
        />
      </Card>
    </div>
  );
}
