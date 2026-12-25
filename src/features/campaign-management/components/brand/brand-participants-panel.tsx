import { useEffect, useRef, useState } from "react";
import { AlertCircle, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { EntityAvatar } from "@/components/shared/entity-avatar";
import { PARTICIPANT_STATUS_META } from "@/constants/campaign-lifecycle-status";
import { brandCampaignsService } from "@/services/brand-campaigns.service";
import type { CampaignParticipant } from "@/types/campaign-management";

export function BrandParticipantsPanel({ campaignId }: { campaignId: string }) {
  const [participants, setParticipants] = useState<CampaignParticipant[] | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);

  function load(isRetry = false) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    brandCampaignsService
      .listParticipants(campaignId)
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setParticipants(res.participants);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId]);

  if (hasError && participants === null) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Couldn't load participants"
        description="Something went wrong reaching the server. Check your connection and try again."
        actionLabel="Retry"
        onAction={() => load(true)}
        isActionLoading={isRetrying}
      />
    );
  }

  if (participants === null) return <Skeleton className="h-24 rounded-xl" />;

  if (participants.length === 0) {
    return <EmptyState icon={Users} title="No creators assigned yet" description="The Creator League team manages who joins this campaign." />;
  }

  return (
    <div className="flex flex-col gap-2.5">
      {participants.map((p) => (
        <Card key={p.id} className="flex items-center justify-between gap-4 p-4">
          <div className="flex min-w-0 items-center gap-3">
            <EntityAvatar name={p.creatorProfile?.displayName ?? "Creator"} size="sm" />
            <div className="min-w-0">
              <p className="truncate font-medium">{p.creatorProfile?.displayName}</p>
            </div>
          </div>
          <Badge variant={PARTICIPANT_STATUS_META[p.status].variant}>{PARTICIPANT_STATUS_META[p.status].label}</Badge>
        </Card>
      ))}
    </div>
  );
}
