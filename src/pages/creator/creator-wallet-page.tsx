import { Wallet } from "lucide-react";
import { PortalPlaceholder } from "@/components/shared/portal-placeholder";

export default function CreatorWalletPage() {
  return (
    <PortalPlaceholder
      icon={Wallet}
      title="Wallet"
      description="Connect an independent wallet (e.g. Trust Wallet) to receive BEP20 payouts here, once wallet connection is implemented. Creator League will never ask for a seed phrase or private key."
      milestone="Phase 4"
    />
  );
}
