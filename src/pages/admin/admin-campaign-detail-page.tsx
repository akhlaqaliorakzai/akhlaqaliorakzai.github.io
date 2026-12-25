import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { PageLoader } from "@/components/shared/page-loader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CampaignStatusBadge } from "@/features/campaign-management/components/campaign-status-badge";
import { CampaignReviewStatusBadge } from "@/features/campaign-management/components/campaign-review-status-badge";
import { CampaignLifecycleControls } from "@/features/campaign-management/components/admin/campaign-lifecycle-controls";
import { AdminCampaignReviewPanel } from "@/features/campaign-management/components/admin/admin-campaign-review-panel";
import { AdminDeliverablesPanel } from "@/features/campaign-management/components/admin/admin-deliverables-panel";
import { AdminParticipantsPanel } from "@/features/campaign-management/components/admin/admin-participants-panel";
import { AdminApplicationsPanel } from "@/features/campaign-management/components/admin/admin-applications-panel";
import { AdminSubmissionsPanel } from "@/features/campaign-management/components/admin/admin-submissions-panel";
import { CAMPAIGN_PLATFORM_META } from "@/constants/campaign-platforms";
import { APP_ROUTES } from "@/constants/app-routes";
import { adminCampaignsService } from "@/services/admin-campaigns.service";
import { ApiError } from "@/services/api-client";
import type { Campaign, CampaignReview } from "@/types/campaign-management";
import { formatCurrency, formatDate } from "@/utils/format";

export default function AdminCampaignDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [campaign, setCampaign] = useState<Campaign | undefined>(undefined);
  const [reviews, setReviews] = useState<CampaignReview[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);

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
    adminCampaignsService
      .get(id)
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setCampaign(res.campaign);
        setReviews(res.reviews);
        setNotFound(false);
        setHasError(false);
      })
      .catch((err) => {
        if (requestId !== requestIdRef.current) return;
        // A genuine 404 (the campaign doesn't exist) is a dead end, never
        // retry-able. Any other failure (network blip, 500) is.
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
        <Link to={APP_ROUTES.admin.campaigns} className="text-sm text-accent-violet hover:underline">
          Back to campaigns
        </Link>
      </div>
    );
  }

  if (!campaign) return <PageLoader />;

  return (
    <div className="flex flex-col gap-6">
      <Link
        to={APP_ROUTES.admin.campaigns}
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to campaigns
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{campaign.title}</h1>
            <CampaignStatusBadge status={campaign.status} />
            {campaign.reviewStatus && <CampaignReviewStatusBadge reviewStatus={campaign.reviewStatus} />}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{campaign.brand?.companyName}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" asChild>
            <Link to={APP_ROUTES.admin.campaignEdit(campaign.id)}>
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </Link>
          </Button>
          <CampaignLifecycleControls campaign={campaign} onChanged={setCampaign} />
        </div>
      </div>

      {campaign.reviewStatus && (
        <AdminCampaignReviewPanel campaign={campaign} reviews={reviews} onChanged={setCampaign} />
      )}

      <Tabs defaultValue="overview">
        <TabsList className="flex-wrap">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="deliverables">Deliverables</TabsTrigger>
          <TabsTrigger value="participants">Participants</TabsTrigger>
          <TabsTrigger value="applications">Applications</TabsTrigger>
          <TabsTrigger value="submissions">Submissions</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-6">
          <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
            <div className="flex flex-col gap-5">
              <Card className="p-5">
                <h2 className="text-lg font-semibold">Description</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {campaign.description || "Not filled in yet."}
                </p>
              </Card>
              <Card className="p-5">
                <h2 className="text-lg font-semibold">Objective</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {campaign.objective || "Not filled in yet."}
                </p>
              </Card>
              {campaign.requirements.length > 0 && (
                <Card className="p-5">
                  <h2 className="text-lg font-semibold">Requirements</h2>
                  <ul className="mt-2 flex flex-col gap-1.5 text-sm text-muted-foreground">
                    {campaign.requirements.map((r) => (
                      <li key={r}>• {r}</li>
                    ))}
                  </ul>
                </Card>
              )}
              {campaign.eligibilityCriteria.length > 0 && (
                <Card className="p-5">
                  <h2 className="text-lg font-semibold">Eligibility criteria</h2>
                  <ul className="mt-2 flex flex-col gap-1.5 text-sm text-muted-foreground">
                    {campaign.eligibilityCriteria.map((r) => (
                      <li key={r}>• {r}</li>
                    ))}
                  </ul>
                </Card>
              )}
              {campaign.submissionInstructions && (
                <Card className="p-5">
                  <h2 className="text-lg font-semibold">Submission instructions</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {campaign.submissionInstructions}
                  </p>
                </Card>
              )}
            </div>

            <Card className="flex flex-col gap-4 p-5">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Start date</span>
                <span className="font-medium">{campaign.startDate ? formatDate(campaign.startDate) : "—"}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">End date</span>
                <span className="font-medium">{campaign.endDate ? formatDate(campaign.endDate) : "—"}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Application deadline</span>
                <span className="font-medium">
                  {campaign.applicationDeadline ? formatDate(campaign.applicationDeadline) : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Planned budget</span>
                <span className="font-medium">
                  {campaign.budgetAmount ? `${formatCurrency(campaign.budgetAmount)} ${campaign.currency}` : "—"}
                </span>
              </div>
              <p className="-mt-2 text-xs text-muted-foreground">
                Informational only — not linked to any Payment record. See the Payouts page for actual creator
                payments.
              </p>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Participant limit</span>
                <span className="font-medium">{campaign.participantLimit ?? "Unlimited"}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Brand approval</span>
                <span className="font-medium">{campaign.requiresBrandApproval ? "Required" : "Not required"}</span>
              </div>
              {campaign.targetPlatforms.length > 0 && (
                <div className="border-t border-border-subtle pt-3">
                  <p className="mb-2 text-xs text-muted-foreground">Target platforms</p>
                  <div className="flex flex-wrap gap-1.5">
                    {campaign.targetPlatforms.map((p) => (
                      <Badge key={p} variant="outline">
                        {CAMPAIGN_PLATFORM_META[p].label}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="deliverables" className="mt-6">
          <AdminDeliverablesPanel campaignId={campaign.id} />
        </TabsContent>

        <TabsContent value="participants" className="mt-6">
          <AdminParticipantsPanel campaignId={campaign.id} />
        </TabsContent>

        <TabsContent value="applications" className="mt-6">
          <AdminApplicationsPanel campaignId={campaign.id} />
        </TabsContent>

        <TabsContent value="submissions" className="mt-6">
          <AdminSubmissionsPanel campaignId={campaign.id} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
