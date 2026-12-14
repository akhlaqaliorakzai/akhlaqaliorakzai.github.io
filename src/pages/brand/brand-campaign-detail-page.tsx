import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageLoader } from "@/components/shared/page-loader";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CampaignStatusBadge } from "@/features/campaign-management/components/campaign-status-badge";
import { BrandParticipantsPanel } from "@/features/campaign-management/components/brand/brand-participants-panel";
import { BrandSubmissionsPanel } from "@/features/campaign-management/components/brand/brand-submissions-panel";
import { CAMPAIGN_PLATFORM_META } from "@/constants/campaign-platforms";
import { APP_ROUTES } from "@/constants/app-routes";
import { brandCampaignsService } from "@/services/brand-campaigns.service";
import type { Campaign } from "@/types/campaign-management";
import { formatDate } from "@/utils/format";

export default function BrandCampaignDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [campaign, setCampaign] = useState<Campaign | null | undefined>(undefined);

  useEffect(() => {
    if (!id) return;
    brandCampaignsService
      .get(id)
      .then((res) => setCampaign(res.campaign))
      .catch(() => setCampaign(null));
  }, [id]);

  if (campaign === undefined) return <PageLoader />;

  if (campaign === null) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-center">
        <h1 className="text-xl font-semibold">Campaign not found</h1>
        <Link to={APP_ROUTES.brand.campaigns} className="text-sm text-accent-violet hover:underline">
          Back to campaigns
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Link
        to={APP_ROUTES.brand.campaigns}
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to campaigns
      </Link>

      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{campaign.title}</h1>
          <CampaignStatusBadge status={campaign.status} />
        </div>
      </div>

      <Tabs defaultValue="overview">
        <TabsList className="flex-wrap">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="participants">Creators</TabsTrigger>
          <TabsTrigger value="submissions">Submissions</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-6">
          <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
            <div className="flex flex-col gap-5">
              <Card className="p-5">
                <h2 className="text-lg font-semibold">Description</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{campaign.description}</p>
              </Card>
              <Card className="p-5">
                <h2 className="text-lg font-semibold">Objective</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{campaign.objective}</p>
              </Card>
              {campaign.deliverableSummary && (
                <Card className="p-5">
                  <h2 className="text-lg font-semibold">Deliverables overview</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{campaign.deliverableSummary}</p>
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
                <span className="text-muted-foreground">Approval workflow</span>
                <span className="font-medium">{campaign.requiresBrandApproval ? "You review content" : "Admin-managed"}</span>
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

        <TabsContent value="participants" className="mt-6">
          <BrandParticipantsPanel campaignId={campaign.id} />
        </TabsContent>

        <TabsContent value="submissions" className="mt-6">
          <BrandSubmissionsPanel campaignId={campaign.id} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
