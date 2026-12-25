import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertCircle, Loader2, Wallet as WalletIcon, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Pagination } from "@/components/shared/pagination";
import { WalletVerificationBadge } from "@/features/finance/components/wallet-verification-badge";
import { adminFinanceService } from "@/services/admin-finance.service";

/**
 * Read-only, for payout reference — admin can never edit a creator's own
 * wallet. See admin-wallets.routes.ts. Deep-linked from the Creator detail
 * page's "View wallets" action (APP_ROUTES.admin.walletsForCreator) — same
 * URL-driven `creatorProfileId` pattern as AdminPaymentsPanel, so a direct
 * navigation or browser refresh always re-applies the same filter.
 */
export function AdminWalletsList() {
  const [searchParams, setSearchParams] = useSearchParams();
  const creatorProfileId = searchParams.get("creatorProfileId") ?? undefined;
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Awaited<ReturnType<typeof adminFinanceService.listWallets>> | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);

  function load(isRetry = false) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    adminFinanceService
      .listWallets({ creatorProfileId, page, pageSize: 20 })
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setResult(res);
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
  }, [creatorProfileId, page]);
  useEffect(() => setPage(1), [creatorProfileId]);

  function clearCreatorFilter() {
    const next = new URLSearchParams(searchParams);
    next.delete("creatorProfileId");
    setSearchParams(next, { replace: true });
  }

  const creatorFilterBanner = creatorProfileId && (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-elevated px-3.5 py-2 text-sm">
      <span className="text-muted-foreground">Showing wallets for one creator.</span>
      <Button variant="ghost" size="sm" onClick={clearCreatorFilter}>
        <X className="h-3.5 w-3.5" />
        Clear filter
      </Button>
    </div>
  );

  if (hasError && !result) {
    return (
      <div className="flex flex-col gap-3">
        {creatorFilterBanner}
        <EmptyState
          icon={AlertCircle}
          title="Couldn't load wallets"
          description="Something went wrong reaching the server. Check your connection and try again."
          actionLabel="Retry"
          onAction={() => load(true)}
          isActionLoading={isRetrying}
        />
      </div>
    );
  }

  if (result === null) {
    return (
      <div className="flex flex-col gap-3">
        {creatorFilterBanner}
        <Skeleton className="h-24 rounded-xl" />
      </div>
    );
  }

  if (result.items.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        {creatorFilterBanner}
        <EmptyState icon={WalletIcon} title="No wallets on file" description="Wallets creators add will appear here." />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {creatorFilterBanner}
      {hasError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm text-destructive">
          <span>Couldn't refresh wallets. Showing the last loaded page.</span>
          <Button variant="secondary" size="sm" onClick={() => load(true)} disabled={isRetrying}>
            {isRetrying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Retry
          </Button>
        </div>
      )}
      <div className="flex flex-col gap-2">
        {result.items.map((wallet) => (
          <Card key={wallet.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
            <div>
              <p className="font-medium">
                {wallet.creatorProfile.displayName}
                {wallet.isPrimary && <span className="ml-2 text-xs text-accent-violet">Primary</span>}
              </p>
              <code className="text-xs text-muted-foreground">
                {wallet.address} ({wallet.network})
              </code>
            </div>
            <WalletVerificationBadge status={wallet.verificationStatus} />
          </Card>
        ))}
      </div>
      <Pagination page={result.page} totalPages={result.totalPages} onPageChange={setPage} />
    </div>
  );
}
