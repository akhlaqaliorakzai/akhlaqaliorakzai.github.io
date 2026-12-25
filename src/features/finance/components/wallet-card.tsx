import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Star, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { WalletVerificationBadge } from "@/features/finance/components/wallet-verification-badge";
import { ApiError } from "@/services/api-client";
import { creatorFinanceService } from "@/services/creator-finance.service";
import type { Wallet } from "@/types/finance";

interface WalletCardProps {
  wallet: Wallet;
  onUpdated: (wallet: Wallet) => void;
  onRemoved: (walletId: string) => void;
}

function truncateAddress(address: string): string {
  if (address.length <= 16) return address;
  return `${address.slice(0, 8)}…${address.slice(-6)}`;
}

export function WalletCard({ wallet, onUpdated, onRemoved }: WalletCardProps) {
  const [isSettingPrimary, setIsSettingPrimary] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  async function handleSetPrimary() {
    setIsSettingPrimary(true);
    try {
      const updated = await creatorFinanceService.updateWallet(wallet.id, { isPrimary: true });
      onUpdated(updated);
      toast.success("Primary wallet updated");
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't update this wallet.";
      toast.error("Couldn't update wallet", { description: message });
    } finally {
      setIsSettingPrimary(false);
    }
  }

  async function handleDelete() {
    setIsDeleting(true);
    try {
      await creatorFinanceService.deleteWallet(wallet.id);
      onRemoved(wallet.id);
      toast.success("Wallet removed");
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't remove this wallet.";
      toast.error("Couldn't remove wallet", { description: message });
    } finally {
      setIsDeleting(false);
      setConfirmOpen(false);
    }
  }

  return (
    <Card className="flex flex-col gap-3 p-4" data-testid="wallet-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {wallet.isPrimary && <Star className="h-4 w-4 fill-accent-violet text-accent-violet" />}
          <span className="font-medium">{wallet.label || wallet.network}</span>
          <span className="text-xs text-muted-foreground">({wallet.network})</span>
        </div>
        <WalletVerificationBadge status={wallet.verificationStatus} />
      </div>

      <code className="w-fit rounded-md bg-surface-elevated px-2 py-1 text-xs">{truncateAddress(wallet.address)}</code>

      <div className="flex flex-wrap gap-2">
        {!wallet.isPrimary && (
          <Button variant="outline" size="sm" disabled={isSettingPrimary} onClick={() => void handleSetPrimary()}>
            {isSettingPrimary ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Star className="h-3.5 w-3.5" />}
            Set as primary
          </Button>
        )}
        <Button variant="ghost" size="sm" onClick={() => setConfirmOpen(true)}>
          <Trash2 className="h-3.5 w-3.5" />
          Remove
        </Button>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Remove this wallet?"
        description={
          wallet.isPrimary
            ? "This is your primary wallet. Removing it does not automatically make another wallet primary — if you have others, you'll need to pick a new primary yourself afterward. You can add this wallet back later, but any payment records that referenced it will keep their amount and status — only the wallet link is cleared."
            : "You can add it back later, but any payment records that referenced it will keep their amount and status — only the wallet link is cleared."
        }
        confirmLabel="Remove"
        isConfirming={isDeleting}
        onConfirm={() => void handleDelete()}
      />
    </Card>
  );
}
