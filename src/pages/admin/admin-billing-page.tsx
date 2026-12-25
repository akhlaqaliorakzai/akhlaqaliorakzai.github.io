import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AdminFinanceOverviewPanel } from "@/features/billing/components/admin-finance-overview-panel";
import { AdminInvoicesPanel } from "@/features/billing/components/admin-invoices-panel";
import { AdminBillingSubmissionsPanel } from "@/features/billing/components/admin-submissions-panel";
import { AdminBankInstructionsPanel } from "@/features/billing/components/admin-bank-instructions-panel";

export default function AdminBillingPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Billing</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Brand invoices and incoming payments. Brands pay by bank transfer outside this app and upload proof here —
          nothing moves money automatically; every payment is independently verified before it counts.
        </p>
      </div>

      <Tabs defaultValue="overview">
        <TabsList className="flex-wrap">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="invoices">Invoices</TabsTrigger>
          <TabsTrigger value="submissions">Payment submissions</TabsTrigger>
          <TabsTrigger value="bank-instructions">Bank instructions</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="mt-6">
          <AdminFinanceOverviewPanel />
        </TabsContent>
        <TabsContent value="invoices" className="mt-6">
          <AdminInvoicesPanel />
        </TabsContent>
        <TabsContent value="submissions" className="mt-6">
          <AdminBillingSubmissionsPanel />
        </TabsContent>
        <TabsContent value="bank-instructions" className="mt-6">
          <AdminBankInstructionsPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
