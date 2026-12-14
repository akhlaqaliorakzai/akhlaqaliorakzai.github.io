import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { ApplicationStatusBadge } from "@/features/campaign-management/components/application-status-badge";
import { APP_ROUTES } from "@/constants/app-routes";
import { creatorCampaignsService } from "@/services/creator-campaigns.service";
import { ApiError } from "@/services/api-client";
import type { CampaignApplication } from "@/types/campaign-management";
import { formatDate } from "@/utils/format";

export function CreatorApplicationsTab() {
  const [applications, setApplications] = useState<CampaignApplication[] | null>(null);
  const [withdrawingId, setWithdrawingId] = useState<string | null>(null);

  function refresh() {
    creatorCampaignsService.myApplications().then((res) => setApplications(res.applications));
  }

  useEffect(refresh, []);

  async function handleWithdraw(applicationId: string) {
    setWithdrawingId(applicationId);
    try {
      await creatorCampaignsService.withdrawApplication(applicationId);
      toast.success("Application withdrawn");
      refresh();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't withdraw application", { description: message });
    } finally {
      setWithdrawingId(null);
    }
  }

  if (applications === null) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-20 rounded-xl" />
      </div>
    );
  }

  if (applications.length === 0) {
    return <EmptyState icon={FileText} title="No applications yet" description="Apply to a campaign from the Discover tab to see it here." />;
  }

  return (
    <div className="flex flex-col gap-2.5">
      {applications.map((application) => (
        <Card key={application.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <Link
              to={APP_ROUTES.creator.campaignDetail(application.campaignId)}
              className="truncate font-medium hover:text-accent-violet"
            >
              {application.campaign?.title}
            </Link>
            <p className="text-xs text-muted-foreground">Applied {formatDate(application.createdAt)}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <ApplicationStatusBadge status={application.status} />
            {application.status === "PENDING" && (
              <Button
                variant="ghost"
                size="sm"
                disabled={withdrawingId === application.id}
                onClick={() => void handleWithdraw(application.id)}
              >
                {withdrawingId === application.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Withdraw
              </Button>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}
