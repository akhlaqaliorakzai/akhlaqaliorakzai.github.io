import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, Check, FileText, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { EntityAvatar } from "@/components/shared/entity-avatar";
import { ApplicationStatusBadge } from "@/features/campaign-management/components/application-status-badge";
import { adminCampaignsService } from "@/services/admin-campaigns.service";
import { ApiError } from "@/services/api-client";
import type { CampaignApplication } from "@/types/campaign-management";
import { formatDate } from "@/utils/format";

export function AdminApplicationsPanel({ campaignId }: { campaignId: string }) {
  const [applications, setApplications] = useState<CampaignApplication[] | null>(null);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);

  function refresh(isRetry = false) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    adminCampaignsService
      .listApplications({ campaignId, pageSize: 50 })
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setApplications(res.items);
        setHasError(false);
        hasLoadedOnceRef.current = true;
      })
      .catch((err) => {
        if (requestId !== requestIdRef.current) return;
        // A failed refresh after an already-successful load (e.g. right
        // after a decision) must not replace the visible list with a
        // persistent error — the decision itself already succeeded
        // independently (its own success toast already fired), so this
        // just means the list may be stale. Keep the original toast-only
        // behavior for that case, and never clear `applications` —
        // whatever was already on screen stays in place. Only a failure
        // before any successful load gets the persistent, retryable error
        // state.
        if (hasLoadedOnceRef.current) {
          const message = err instanceof ApiError ? err.message : "Something went wrong.";
          toast.error("Couldn't load applications", { description: message });
        } else {
          setHasError(true);
        }
      })
      .finally(() => {
        if (requestId !== requestIdRef.current) return;
        if (isRetry) setIsRetrying(false);
      });
  }

  useEffect(refresh, [campaignId]);

  async function decide(applicationId: string, decision: "ACCEPTED" | "REJECTED") {
    setDecidingId(applicationId);
    try {
      await adminCampaignsService.decideApplication(applicationId, decision);
      toast.success(decision === "ACCEPTED" ? "Application accepted" : "Application rejected");
      refresh();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't decide application", { description: message });
    } finally {
      setDecidingId(null);
    }
  }

  if (hasError && applications === null) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Couldn't load applications"
        description="Something went wrong reaching the server. Check your connection and try again."
        actionLabel="Retry"
        onAction={() => refresh(true)}
        isActionLoading={isRetrying}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Applications</h2>

      {applications === null ? (
        <Skeleton className="h-24 rounded-xl" />
      ) : applications.length === 0 ? (
        <EmptyState icon={FileText} title="No applications yet" description="Applications will appear here once creators apply." />
      ) : (
        <div className="flex flex-col gap-2.5">
          {applications.map((application) => (
            <Card key={application.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <EntityAvatar name={application.creatorProfile?.displayName ?? "Creator"} size="sm" />
                <div className="min-w-0">
                  <p className="truncate font-medium">{application.creatorProfile?.displayName}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    Applied {formatDate(application.createdAt)}
                    {application.message ? ` · "${application.message}"` : ""}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <ApplicationStatusBadge status={application.status} />
                {application.status === "PENDING" && (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={decidingId === application.id}
                      onClick={() => void decide(application.id, "ACCEPTED")}
                    >
                      {decidingId === application.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                      Accept
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={decidingId === application.id}
                      onClick={() => void decide(application.id, "REJECTED")}
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </Button>
                  </>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
