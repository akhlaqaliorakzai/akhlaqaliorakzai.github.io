import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Briefcase } from "lucide-react";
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

  useEffect(() => {
    creatorCampaignsService.myParticipations().then((res) => setParticipations(res.participations));
  }, []);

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
