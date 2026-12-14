import { AdminSubmissionsPanel } from "@/features/campaign-management/components/admin/admin-submissions-panel";

export default function AdminSubmissionsPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Submissions</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every creator submission across every campaign, awaiting your review.
        </p>
      </div>
      <AdminSubmissionsPanel />
    </div>
  );
}
