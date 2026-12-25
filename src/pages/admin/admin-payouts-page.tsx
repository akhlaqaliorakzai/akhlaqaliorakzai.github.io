import { useSearchParams } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AdminPaymentsPanel } from "@/features/finance/components/admin-payments-panel";
import { AdminWalletsList } from "@/features/finance/components/admin-wallets-list";

const VALID_TABS = ["payments", "wallets"] as const;
type PayoutsTab = (typeof VALID_TABS)[number];

/**
 * Mirrors `creator-campaigns-page.tsx`'s own `?tab=` pattern — needed so
 * `APP_ROUTES.admin.walletsForCreator(id)` actually lands on the wallets
 * tab: Radix `TabsContent` unmounts inactive panels by default, so without
 * reading this, a link into the wallets tab would still render Payment
 * records first and never mount (or fetch) `AdminWalletsList` at all.
 */
function readTabParam(searchParams: URLSearchParams): PayoutsTab {
  const requested = searchParams.get("tab");
  return (VALID_TABS as readonly string[]).includes(requested ?? "") ? (requested as PayoutsTab) : "payments";
}

export default function AdminPayoutsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = readTabParam(searchParams);

  function handleTabChange(tab: string) {
    const next = new URLSearchParams(searchParams);
    if (tab === "payments") {
      next.delete("tab");
    } else {
      next.set("tab", tab);
    }
    setSearchParams(next, { replace: true });
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Payouts</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Create and manage payment records, and reference creator wallet addresses for payout.
          Nothing here moves funds automatically — a real transfer happens outside this app, and
          an admin records the result here afterward.
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList>
          <TabsTrigger value="payments">Payment records</TabsTrigger>
          <TabsTrigger value="wallets">Creator wallets</TabsTrigger>
        </TabsList>
        <TabsContent value="payments" className="mt-6">
          <AdminPaymentsPanel />
        </TabsContent>
        <TabsContent value="wallets" className="mt-6">
          <AdminWalletsList />
        </TabsContent>
      </Tabs>
    </div>
  );
}
