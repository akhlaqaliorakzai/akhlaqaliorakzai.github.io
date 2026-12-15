import { useState } from "react";
import { Ban, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";

interface AccountStatusToggleProps {
  isActive: boolean;
  /** Used only in the confirmation copy (e.g. a creator's display name or a brand's company name). */
  entityLabel: string;
  onConfirm: () => Promise<void>;
}

/**
 * The actual enforcement (require-auth.ts re-checking User.isActive on
 * every request) already exists and is immediate — this is only the UI
 * trigger for it. Deactivating never touches the account's existing
 * campaigns, submissions, payments, wallets, or referrals; it only blocks
 * future login/API access.
 */
export function AccountStatusToggle({ isActive, entityLabel, onConfirm }: AccountStatusToggleProps) {
  const [open, setOpen] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);

  async function handleConfirm() {
    setIsConfirming(true);
    try {
      await onConfirm();
      setOpen(false);
    } finally {
      setIsConfirming(false);
    }
  }

  return (
    <>
      <Button type="button" size="sm" variant={isActive ? "outline" : "secondary"} onClick={() => setOpen(true)}>
        {isActive ? <Ban className="h-3.5 w-3.5" /> : <RotateCcw className="h-3.5 w-3.5" />}
        {isActive ? "Deactivate" : "Reactivate"}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={isActive ? "Deactivate this account?" : "Reactivate this account?"}
        description={
          isActive
            ? `${entityLabel} will be immediately signed out and blocked from logging back in. Their existing campaigns, submissions, payments, wallets, and referrals are not affected — only login/API access is blocked.`
            : `${entityLabel} will be able to log in again immediately.`
        }
        confirmLabel={isActive ? "Deactivate" : "Reactivate"}
        confirmVariant={isActive ? "destructive" : "primary"}
        isConfirming={isConfirming}
        onConfirm={() => void handleConfirm()}
      />
    </>
  );
}
