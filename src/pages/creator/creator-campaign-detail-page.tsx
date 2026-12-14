import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageLoader } from "@/components/shared/page-loader";
import { CampaignStatusBadge } from "@/features/campaign-management/components/campaign-status-badge";
import { ApplicationStatusBadge } from "@/features/campaign-management/components/application-status-badge";
import { CreatorApplyDialog } from "@/features/campaign-management/components/creator/creator-apply-dialog";
import { CreatorDeliverableCard } from "@/features/campaign-management/components/creator/creator-deliverable-card";
import { CAMPAIGN_PLATFORM_META } from "@/constants/campaign-platforms";
import { APP_ROUTES } from "@/constants/app-routes";
import { creatorCampaignsService } from "@/services/creator-campaigns.service";
import type {
  Campaign,
  CampaignApplication,
  CampaignDeliverable,
  CampaignParticipant,
  Submission,
} from "@/types/campaign-management";
import { formatDate } from "@/utils/format";

export default function CreatorCampaignDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [campaign, setCampaign] = useState<Campaign | null | undefined>(undefined);
  const [application, setApplication] = useState<CampaignApplication | null>(null);
  const [participation, setParticipation] = useState<CampaignParticipant | null>(null);
  const [deliverables, setDeliverables] = useState<CampaignDeliverable[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);

  function refreshRelationship() {
    if (!id) return;
    creatorCampaignsService.myApplications().then((res) => {
      setApplication(res.applications.find((a) => a.campaignId === id) ?? null);
    });
    creatorCampaignsService.myParticipations().then((res) => {
      const found = res.participations.find((p) => p.campaignId === id && p.status === "ACTIVE") ?? null;
      setParticipation(found);
      if (found) {
        creatorCampaignsService.listDeliverables(id).then((d) => setDeliverables(d.deliverables));
        creatorCampaignsService.mySubmissions().then((s) =>
          setSubmissions(s.submissions.filter((sub) => sub.campaignId === id)),
        );
      }
    });
  }

  useEffect(() => {
    if (!id) return;
    creatorCampaignsService
      .get(id)
      .then((res) => setCampaign(res.campaign))
      .catch(() => setCampaign(null));
    refreshRelationship();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (campaign === undefined) return <PageLoader />;

  if (campaign === null) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-center">
        <h1 className="text-xl font-semibold">Campaign not found</h1>
        <Link to={APP_ROUTES.creator.campaigns} className="text-sm text-accent-violet hover:underline">
          Back to campaigns
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Link
        to={APP_ROUTES.creator.campaigns}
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

        {!application && !participation && campaign.status === "ACTIVE" && (
          <CreatorApplyDialog
            campaignId={campaign.id}
            campaignTitle={campaign.title}
            onApplied={refreshRelationship}
          />
        )}
        {application && !participation && (
          <Card className="flex items-center gap-2 px-4 py-2.5">
            <span className="text-sm text-muted-foreground">Your application:</span>
            <ApplicationStatusBadge status={application.status} />
          </Card>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <div className="flex flex-col gap-5">
          <Card className="p-5">
            <h2 className="text-lg font-semibold">Description</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{campaign.description}</p>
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
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{campaign.submissionInstructions}</p>
            </Card>
          )}

          {participation && (
            <div className="flex flex-col gap-3">
              <h2 className="text-lg font-semibold">Your deliverables</h2>
              {deliverables.length === 0 ? (
                <p className="text-sm text-muted-foreground">No deliverables have been added to this campaign yet.</p>
              ) : (
                deliverables.map((deliverable) => (
                  <CreatorDeliverableCard
                    key={deliverable.id}
                    campaignId={campaign.id}
                    deliverable={deliverable}
                    submission={submissions.find((s) => s.deliverableId === deliverable.id)}
                    onSubmitted={refreshRelationship}
                  />
                ))
              )}
            </div>
          )}
        </div>

        <Card className="flex flex-col gap-4 p-5">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Application deadline</span>
            <span className="font-medium">
              {campaign.applicationDeadline ? formatDate(campaign.applicationDeadline) : "—"}
            </span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">End date</span>
            <span className="font-medium">{campaign.endDate ? formatDate(campaign.endDate) : "—"}</span>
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
    </div>
  );
}
