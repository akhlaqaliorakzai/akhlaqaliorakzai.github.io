import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, Briefcase } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { CampaignStatusBadge } from "@/features/campaign-management/components/campaign-status-badge";
import { PARTICIPANT_STATUS_META } from "@/constants/campaign-lifecycle-status";
import { Badge } from "@/components/ui/badge";
import { APP_ROUTES } from "@/constants/app-routes";
import { creatorCampaignsService } from "@/services/creator-campaigns.service";
import type { CampaignParticipant } from "@/types/campaign-management";

export function CreatorMyCampaignsTab() {
  const [participations, setParticipations] = useState<CampaignParticipant[] | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);

  function load(isRetry: boolean) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    creatorCampaignsService
      .myParticipations()
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setParticipations(res.participations);
        setHasError(false);
      })
      .catch(() => {
        if (requestId !== requestIdRef.current) return;
        setHasError(true);
      })
      .finally(() => {
        if (requestId !== requestIdRef.current) return;
        if (isRetry) setIsRetrying(false);
      });
  }

  useEffect(() => {
    load(false);
  }, []);

  if (hasError && participations === null) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Couldn't load your campaigns"
        description="Something went wrong reaching the server. Check your connection and try again."
        actionLabel="Retry"
        onAction={() => load(true)}
        isActionLoading={isRetrying}
      />
    );
  }

  if (participations === null) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-20 rounded-xl" />
      </div>
    );
  }

  if (participations.length === 0) {
    return <EmptyState icon={Briefcase} title="No accepted campaigns yet" description="Once an application is accepted, it will show up here." />;
  }

  return (
    <div className="flex flex-col gap-2.5">
      {participations.map((p) => (
        <Link key={p.id} to={APP_ROUTES.creator.campaignDetail(p.campaignId)}>
          <Card className="flex items-center justify-between gap-4 p-4 transition-colors hover:border-accent-violet/40">
            <div className="min-w-0">
              <p className="truncate font-medium">{p.campaign?.title}</p>
              <p className="text-xs text-muted-foreground">Joined {new Date(p.createdAt).toLocaleDateString()}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {p.campaign && <CampaignStatusBadge status={p.campaign.status} />}
              <Badge variant={PARTICIPANT_STATUS_META[p.status].variant}>{PARTICIPANT_STATUS_META[p.status].label}</Badge>
            </div>
          </Card>
        </Link>
      ))}
    </div>
  );
}
