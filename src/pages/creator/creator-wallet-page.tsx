import { useEffect, useRef, useState } from "react";
import { AlertCircle, Wallet as WalletIcon } from "lucide-react";
import { PageLoader } from "@/components/shared/page-loader";
import { EmptyState } from "@/components/shared/empty-state";
import { creatorFinanceService } from "@/services/creator-finance.service";
import { AddWalletDialog } from "@/features/finance/components/add-wallet-dialog";
import { WalletCard } from "@/features/finance/components/wallet-card";
import type { Wallet } from "@/types/finance";

export default function CreatorWalletPage() {
  const [wallets, setWallets] = useState<Wallet[] | null>(null);
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);
  const hasLoadedOnceRef = useRef(false);

  function load(isRetry: boolean) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    creatorFinanceService
      .listWallets()
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setWallets(res);
        setHasError(false);
        hasLoadedOnceRef.current = true;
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

  if (hasError && !wallets) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Couldn't load your wallets"
        description="Something went wrong reaching the server. Check your connection and try again."
        actionLabel="Retry"
        onAction={() => load(true)}
        isActionLoading={isRetrying}
      />
    );
  }

  if (!wallets) return <PageLoader />;

  function handleAdded(wallet: Wallet) {
    setWallets((prev) => {
      const list = prev ?? [];
      // A new primary wallet un-primaries the others on the server — mirror
      // that locally so the UI doesn't show two "primary" wallets until a
      // refetch.
      const updated = wallet.isPrimary ? list.map((w) => ({ ...w, isPrimary: false })) : list;
      return [wallet, ...updated];
    });
  }

  function handleUpdated(wallet: Wallet) {
    setWallets((prev) =>
      (prev ?? []).map((w) => (w.id === wallet.id ? wallet : wallet.isPrimary ? { ...w, isPrimary: false } : w)),
    );
  }

  function handleRemoved(walletId: string) {
    setWallets((prev) => (prev ?? []).filter((w) => w.id !== walletId));
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Wallet</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Independent, self-custody wallets only — we never ask for a private key or seed
            phrase, and never move funds automatically.
          </p>
        </div>
        <AddWalletDialog onAdded={handleAdded} />
      </div>

      {wallets.length === 0 ? (
        <EmptyState
          icon={WalletIcon}
          title="No wallets yet"
          description="Add a wallet address to tell us where you'd like to receive payments."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {wallets.map((wallet) => (
            <WalletCard key={wallet.id} wallet={wallet} onUpdated={handleUpdated} onRemoved={handleRemoved} />
          ))}
        </div>
      )}
    </div>
  );
}
