import { AdminSocialMetricsPanel } from "@/features/social/components/admin-social-metrics-panel";

export default function AdminSocialMetricsPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Social statistics review</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Review creators' self-reported social statistics. Approving a submission marks it
          admin-reviewed — it is still self-reported data, never independently verified.
        </p>
      </div>
      <AdminSocialMetricsPanel />
    </div>
  );
}
