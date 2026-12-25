import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { PageLoader } from "@/components/shared/page-loader";
import { CampaignStatusBadge } from "@/features/campaign-management/components/campaign-status-badge";
import { ApplicationStatusBadge } from "@/features/campaign-management/components/application-status-badge";
import { CreatorApplyDialog } from "@/features/campaign-management/components/creator/creator-apply-dialog";
import { CreatorDeliverableCard } from "@/features/campaign-management/components/creator/creator-deliverable-card";
import { CAMPAIGN_PLATFORM_META } from "@/constants/campaign-platforms";
import { APP_ROUTES } from "@/constants/app-routes";
import { creatorCampaignsService } from "@/services/creator-campaigns.service";
import { ApiError } from "@/services/api-client";
import type {
  Campaign,
  CampaignApplication,
  CampaignDeliverable,
  CampaignParticipant,
  Submission,
} from "@/types/campaign-management";
import { formatCurrency, formatDate } from "@/utils/format";

export default function CreatorCampaignDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [campaign, setCampaign] = useState<Campaign | undefined>(undefined);
  const [notFound, setNotFound] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);
  const [application, setApplication] = useState<CampaignApplication | null>(null);
  const [participation, setParticipation] = useState<CampaignParticipant | null>(null);
  const [deliverables, setDeliverables] = useState<CampaignDeliverable[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);

  function refreshRelationship() {
    if (!id) return;
    // Independent of the main campaign load above — an apply/submit action
    // has already succeeded on its own (with its own success toast) by the
    // time this runs, so a failure here must never imply that action
    // failed, and must never replace the loaded campaign with an error.
    // It only means the application/participation badge may be stale.
    creatorCampaignsService
      .myApplications()
      .then((res) => {
        setApplication(res.applications.find((a) => a.campaignId === id) ?? null);
      })
      .catch(() => {
        toast.error("Couldn't refresh your application status", { description: "Showing what was last loaded." });
      });
    creatorCampaignsService
      .myParticipations()
      .then((res) => {
        const found = res.participations.find((p) => p.campaignId === id && p.status === "ACTIVE") ?? null;
        setParticipation(found);
        if (found) {
          creatorCampaignsService
            .listDeliverables(id)
            .then((d) => setDeliverables(d.deliverables))
            .catch(() => {
              toast.error("Couldn't refresh deliverables", { description: "Showing what was last loaded." });
            });
          creatorCampaignsService
            .mySubmissions()
            .then((s) => setSubmissions(s.submissions.filter((sub) => sub.campaignId === id)))
            .catch(() => {
              toast.error("Couldn't refresh your submissions", { description: "Showing what was last loaded." });
            });
        }
      })
      .catch(() => {
        toast.error("Couldn't refresh your participation status", { description: "Showing what was last loaded." });
      });
  }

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
    creatorCampaignsService
      .get(id)
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setCampaign(res.campaign);
        setNotFound(false);
        setHasError(false);
      })
      .catch((err) => {
        if (requestId !== requestIdRef.current) return;
        // A genuine 404 (the campaign doesn't exist, or this creator has no
        // visibility into it) is a dead end, never retry-able. Any other
        // failure (network blip, 500) is.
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
    refreshRelationship();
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
        <Link to={APP_ROUTES.creator.campaigns} className="text-sm text-accent-violet hover:underline">
          Back to campaigns
        </Link>
      </div>
    );
  }

  if (!campaign) return <PageLoader />;

  // Mirrors the backend's own check (applications.service.ts:
  // `campaign.applicationDeadline.getTime() < Date.now()`) — the backend
  // still independently enforces this with a 409; this only hides a
  // button that would otherwise fail.
  const deadlinePassed = campaign.applicationDeadline
    ? new Date(campaign.applicationDeadline).getTime() < Date.now()
    : false;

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

        {campaign.status === "ACTIVE" && !deadlinePassed && (
          <CreatorApplyDialog
            campaignId={campaign.id}
            campaignTitle={campaign.title}
            alreadyApplied={!!application || !!participation}
            onApplied={refreshRelationship}
          />
        )}
        {!application && !participation && campaign.status === "ACTIVE" && deadlinePassed && (
          <Card className="flex items-center gap-2 px-4 py-2.5">
            <span className="text-sm text-muted-foreground">Applications are closed — the deadline has passed.</span>
          </Card>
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
            <span className="text-muted-foreground">Participant limit</span>
            <span className="font-medium">{campaign.participantLimit ?? "Unlimited"}</span>
          </div>
          {campaign.budgetAmount && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Planned budget</span>
              <span className="font-medium">{formatCurrency(campaign.budgetAmount)} {campaign.currency}</span>
            </div>
          )}
          {campaign.budgetAmount && (
            <p className="-mt-2 text-xs text-muted-foreground">
              The campaign's overall planned budget — not a per-creator payment amount or guarantee.
            </p>
          )}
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
