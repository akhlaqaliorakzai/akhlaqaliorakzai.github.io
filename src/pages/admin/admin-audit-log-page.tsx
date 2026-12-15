import { useEffect, useState } from "react";
import { History } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { adminDirectoryService } from "@/services/admin-directory.service";
import type { AuditAction, AuditLogEntry } from "@/types/admin-account";
import type { PaginatedResult } from "@/types/campaign-management";
import { formatDate } from "@/utils/format";

const AUDIT_ACTIONS: AuditAction[] = [
  "USER_REGISTERED",
  "USER_LOGIN_SUCCESS",
  "USER_LOGIN_FAILED",
  "USER_LOGOUT",
  "USER_DEACTIVATED",
  "USER_REACTIVATED",
  "BRAND_INVITATION_CREATED",
  "BRAND_INVITATION_ACCEPTED",
  "BRAND_INVITATION_REVOKED",
  "ADMIN_BOOTSTRAPPED",
  "CAMPAIGN_CREATED",
  "CAMPAIGN_UPDATED",
  "CAMPAIGN_STATUS_CHANGED",
  "CAMPAIGN_APPLICATION_SUBMITTED",
  "CAMPAIGN_APPLICATION_WITHDRAWN",
  "CAMPAIGN_APPLICATION_DECIDED",
  "CAMPAIGN_PARTICIPANT_ASSIGNED",
  "CAMPAIGN_PARTICIPANT_REMOVED",
  "CAMPAIGN_DELIVERABLE_CREATED",
  "CAMPAIGN_DELIVERABLE_UPDATED",
  "SUBMISSION_CREATED",
  "SUBMISSION_RESUBMITTED",
  "SUBMISSION_REVIEWED",
  "EXTERNAL_ACCOUNT_LINKED",
  "SOCIAL_METRIC_SUBMITTED",
  "SOCIAL_METRIC_REVIEWED",
  "SOCIAL_METRIC_API_SYNCED",
  "CREATOR_REFERRAL_RECORDED",
  "CREATOR_REFERRAL_REVOKED",
  "WALLET_ADDED",
  "WALLET_UPDATED",
  "WALLET_REMOVED",
  "PAYMENT_RECORD_CREATED",
  "PAYMENT_STATUS_CHANGED",
];

function actionLabel(action: AuditAction): string {
  return action
    .toLowerCase()
    .split("_")
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");
}

export default function AdminAuditLogPage() {
  const [action, setAction] = useState<AuditAction | "All">("All");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<PaginatedResult<AuditLogEntry> | null>(null);

  useEffect(() => {
    adminDirectoryService
      .listAuditLog({ action: action === "All" ? undefined : action, page, pageSize: 25 })
      .then(setResult);
  }, [action, page]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Audit log</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every sensitive action taken across the app, in one read-only timeline — who did what,
          and when. This never includes a password, token, or wallet private key.
        </p>
      </div>

      <Card className="p-4">
        <Select
          value={action}
          onValueChange={(v) => {
            setAction(v as AuditAction | "All");
            setPage(1);
          }}
        >
          <SelectTrigger className="w-auto min-w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="All">All actions</SelectItem>
            {AUDIT_ACTIONS.map((a) => (
              <SelectItem key={a} value={a}>
                {actionLabel(a)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Card>

      {result === null ? (
        <div className="flex flex-col gap-2.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      ) : result.items.length === 0 ? (
        <EmptyState icon={History} title="No entries match that filter" description="Try a different action filter." />
      ) : (
        <>
          <div className="flex flex-col gap-2">
            {result.items.map((entry) => (
              <Card key={entry.id} className="flex flex-col gap-1.5 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{actionLabel(entry.action)}</p>
                  <p className="text-xs text-muted-foreground">{formatDate(entry.createdAt)}</p>
                </div>
                <p className="text-xs text-muted-foreground">
                  {entry.actor ? `${entry.actor.email} (${entry.actor.role.toLowerCase()})` : "System"}
                  {entry.targetType && (
                    <>
                      {" "}
                      · {entry.targetType}
                      {entry.targetId && ` #${entry.targetId.slice(0, 8)}`}
                    </>
                  )}
                </p>
                {entry.metadata && Object.keys(entry.metadata).length > 0 && (
                  <code className="mt-1 overflow-x-auto rounded-md bg-surface-elevated px-2.5 py-1.5 text-xs text-muted-foreground">
                    {JSON.stringify(entry.metadata)}
                  </code>
                )}
              </Card>
            ))}
          </div>
          <Pagination page={result.page} totalPages={result.totalPages} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
