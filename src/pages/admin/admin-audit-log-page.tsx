import { Fragment, useEffect, useRef, useState } from "react";
import { AlertCircle, History, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { adminDirectoryService } from "@/services/admin-directory.service";
import { AUDIT_ACTIONS, type AuditAction, type AuditLogEntry } from "@/types/admin-account";
import type { PaginatedResult } from "@/types/campaign-management";
import { formatDate } from "@/utils/format";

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
  const [hasError, setHasError] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const requestIdRef = useRef(0);

  function load(isRetry = false) {
    const requestId = ++requestIdRef.current;
    if (isRetry) setIsRetrying(true);
    adminDirectoryService
      .listAuditLog({ action: action === "All" ? undefined : action, page, pageSize: 25 })
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setResult(res);
        setHasError(false);
      })
      .catch(() => {
        if (requestId !== requestIdRef.current) return;
        // Deliberately does not clear `result` — a failed load/refresh
        // (whether the initial load, a filter/page change, or a retry)
        // leaves whatever was already on screen in place rather than
        // wiping it. Only a failure before any successful load gets the
        // persistent, full-page error state below; once a page has loaded
        // once, a later failure instead surfaces as the inline "couldn't
        // refresh" banner so the admin can see and retry without losing
        // their place.
        setHasError(true);
      })
      .finally(() => {
        if (requestId !== requestIdRef.current) return;
        if (isRetry) setIsRetrying(false);
      });
  }

  useEffect(() => {
    load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

      <Card elevated className="p-4">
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

      {hasError && result === null ? (
        <EmptyState
          icon={AlertCircle}
          title="Couldn't load the audit log"
          description="Something went wrong reaching the server. Check your connection and try again."
          actionLabel="Retry"
          onAction={() => load(true)}
          isActionLoading={isRetrying}
        />
      ) : result === null ? (
        <div className="flex flex-col gap-2 rounded-xl border border-border p-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full rounded-lg" />
          ))}
        </div>
      ) : result.items.length === 0 ? (
        <EmptyState icon={History} title="No entries match that filter" description="Try a different action filter." />
      ) : (
        <>
          {hasError && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm text-destructive">
              <span>Couldn't refresh the audit log. Showing the last loaded results.</span>
              <Button variant="secondary" size="sm" onClick={() => load(true)} disabled={isRetrying}>
                {isRetrying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Retry
              </Button>
            </div>
          )}
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Action</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead className="hidden sm:table-cell">Target</TableHead>
                <TableHead className="hidden md:table-cell">Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((entry) => {
                const hasMetadata = entry.metadata && Object.keys(entry.metadata).length > 0;
                return (
                  <Fragment key={entry.id}>
                    <TableRow className={hasMetadata ? "border-b-0" : undefined}>
                      <TableCell className="font-medium">{actionLabel(entry.action)}</TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {entry.actor ? `${entry.actor.email} (${entry.actor.role.toLowerCase()})` : "System"}
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground sm:table-cell">
                        {entry.targetType ? (
                          <>
                            {entry.targetType}
                            {entry.targetId && ` #${entry.targetId.slice(0, 8)}`}
                          </>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="hidden whitespace-nowrap text-muted-foreground md:table-cell">
                        {formatDate(entry.createdAt)}
                      </TableCell>
                    </TableRow>
                    {hasMetadata && (
                      <TableRow>
                        <TableCell colSpan={4} className="pt-0">
                          <code className="block overflow-x-auto rounded-md bg-surface-elevated px-2.5 py-1.5 text-xs text-muted-foreground">
                            {JSON.stringify(entry.metadata)}
                          </code>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
          <Pagination page={result.page} totalPages={result.totalPages} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
