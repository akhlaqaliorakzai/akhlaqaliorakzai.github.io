import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AdminPaymentsPanel } from "@/features/finance/components/admin-payments-panel";
import { AdminWalletsList } from "@/features/finance/components/admin-wallets-list";

export default function AdminPayoutsPage() {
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

      <Tabs defaultValue="payments">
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
