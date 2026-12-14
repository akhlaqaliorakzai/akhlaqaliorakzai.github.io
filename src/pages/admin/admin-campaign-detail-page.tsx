import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageLoader } from "@/components/shared/page-loader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CampaignStatusBadge } from "@/features/campaign-management/components/campaign-status-badge";
import { CampaignLifecycleControls } from "@/features/campaign-management/components/admin/campaign-lifecycle-controls";
import { AdminDeliverablesPanel } from "@/features/campaign-management/components/admin/admin-deliverables-panel";
import { AdminParticipantsPanel } from "@/features/campaign-management/components/admin/admin-participants-panel";
import { AdminApplicationsPanel } from "@/features/campaign-management/components/admin/admin-applications-panel";
import { AdminSubmissionsPanel } from "@/features/campaign-management/components/admin/admin-submissions-panel";
import { CAMPAIGN_PLATFORM_META } from "@/constants/campaign-platforms";
import { APP_ROUTES } from "@/constants/app-routes";
import { adminCampaignsService } from "@/services/admin-campaigns.service";
import type { Campaign } from "@/types/campaign-management";
import { formatCurrency, formatDate } from "@/utils/format";

export default function AdminCampaignDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [campaign, setCampaign] = useState<Campaign | null>(null);

  useEffect(() => {
    if (!id) return;
    adminCampaignsService.get(id).then((res) => setCampaign(res.campaign));
  }, [id]);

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
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{campaign.description}</p>
              </Card>
              <Card className="p-5">
                <h2 className="text-lg font-semibold">Objective</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{campaign.objective}</p>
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
                <span className="text-muted-foreground">Budget</span>
                <span className="font-medium">
                  {campaign.budgetAmount ? `${formatCurrency(campaign.budgetAmount)} ${campaign.currency}` : "—"}
                </span>
              </div>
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
