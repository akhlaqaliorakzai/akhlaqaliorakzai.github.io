import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertCircle, Loader2, Share2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Pagination } from "@/components/shared/pagination";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { ReferralStatusBadge } from "@/features/finance/components/referral-status-badge";
import { adminFinanceService } from "@/services/admin-finance.service";
import { ApiError } from "@/services/api-client";
import type { AdminReferral } from "@/types/finance";
import { formatDate } from "@/utils/format";

export function AdminReferralsPanel() {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Awaited<ReturnType<typeof adminFinanceService.listReferrals>> | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [revokeTarget, setRevokeTarget] = useState<AdminReferral | null>(null);
  const [isActing, setIsActing] = useState(false);

  function refresh(isRetry = false) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    adminFinanceService
      .listReferrals({ page, pageSize: 20 })
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setResult(res);
        setHasError(false);
      })
      .catch(() => {
        if (requestId !== requestIdRef.current) return;
        // Deliberately does not clear `result` — a failed refresh (whether
        // the initial load, a page change, or a post-revoke reload) leaves
        // whatever was already on screen in place rather than wiping it.
        // Only a failure before any successful load gets the persistent,
        // full-panel error state below; once a page has loaded once, a
        // later failure instead surfaces as the inline "couldn't refresh"
        // banner so the admin can see and retry without losing their place.
        setHasError(true);
      })
      .finally(() => {
        if (requestId !== requestIdRef.current) return;
        if (isRetry) setIsRetrying(false);
      });
  }

  useEffect(() => {
    refresh(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  async function handleRevoke() {
    if (!revokeTarget) return;
    setIsActing(true);
    try {
      await adminFinanceService.revokeReferral(revokeTarget.id, reasons[revokeTarget.id]);
      toast.success("Referral revoked");
      setRevokeTarget(null);
      refresh();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong.";
      toast.error("Couldn't revoke referral", { description: message });
    } finally {
      setIsActing(false);
    }
  }

  if (hasError && result === null) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Couldn't load referrals"
        description="Something went wrong reaching the server. Check your connection and try again."
        actionLabel="Retry"
        onAction={() => refresh(true)}
        isActionLoading={isRetrying}
      />
    );
  }

  if (result === null) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-20 rounded-xl" />
      </div>
    );
  }

  if (result.items.length === 0) {
    return (
      <EmptyState
        icon={Share2}
        title="No referrals yet"
        description="When a creator redeems another creator's referral code, it will show up here."
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {hasError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm text-destructive">
          <span>Couldn't refresh referrals. Showing the last loaded results.</span>
          <Button variant="secondary" size="sm" onClick={() => refresh(true)} disabled={isRetrying}>
            {isRetrying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Retry
          </Button>
        </div>
      )}
      <div className="flex flex-col gap-3">
        {result.items.map((referral) => (
          <Card key={referral.id} className="flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium">
                  {referral.referrer.displayName} <span className="text-muted-foreground">referred</span>{" "}
                  {referral.referred.displayName}
                </p>
                <p className="text-xs text-muted-foreground">{formatDate(referral.createdAt)}</p>
              </div>
              <ReferralStatusBadge status={referral.status} />
            </div>

            {referral.status === "ACTIVE" ? (
              <div className="flex flex-col gap-2">
                <Textarea
                  placeholder="Optional reason for revoking..."
                  rows={2}
                  value={reasons[referral.id] ?? ""}
                  onChange={(e) => setReasons((prev) => ({ ...prev, [referral.id]: e.target.value }))}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-fit"
                  onClick={() => setRevokeTarget(referral)}
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Revoke
                </Button>
              </div>
            ) : (
              referral.revokedReason && (
                <p className="text-xs text-muted-foreground">Revoked: "{referral.revokedReason}"</p>
              )
            )}
          </Card>
        ))}
      </div>

      <Pagination page={result.page} totalPages={result.totalPages} onPageChange={setPage} />

      <ConfirmDialog
        open={!!revokeTarget}
        onOpenChange={(open) => !open && setRevokeTarget(null)}
        title="Revoke this referral?"
        description={`${revokeTarget?.referrer.displayName ?? ""} will no longer be credited as ${revokeTarget?.referred.displayName ?? ""}'s referrer. This cannot be undone.`}
        confirmLabel="Revoke"
        isConfirming={isActing}
        onConfirm={() => void handleRevoke()}
      />
    </div>
  );
}
