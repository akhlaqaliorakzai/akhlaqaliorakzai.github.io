import { useEffect, useState } from "react";
import { Wallet as WalletIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Pagination } from "@/components/shared/pagination";
import { WalletVerificationBadge } from "@/features/finance/components/wallet-verification-badge";
import { adminFinanceService } from "@/services/admin-finance.service";

/** Read-only, for payout reference — admin can never edit a creator's own wallet. See admin-wallets.routes.ts. */
export function AdminWalletsList() {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Awaited<ReturnType<typeof adminFinanceService.listWallets>> | null>(null);

  useEffect(() => {
    adminFinanceService.listWallets({ page, pageSize: 20 }).then(setResult);
  }, [page]);

  if (result === null) {
    return <Skeleton className="h-24 rounded-xl" />;
  }

  if (result.items.length === 0) {
    return (
      <EmptyState icon={WalletIcon} title="No wallets on file" description="Wallets creators add will appear here." />
    );
  }

  return (
    <div className="flex flex-col gap-3">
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
