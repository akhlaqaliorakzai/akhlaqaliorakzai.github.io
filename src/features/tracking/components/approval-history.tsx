import { CheckCircle2, FileEdit, PencilLine, Wallet } from "lucide-react";
import type { ApprovalHistoryEntry } from "@/types";
import { cn } from "@/utils/cn";

const ACTION_META: Record<ApprovalHistoryEntry["action"], { icon: typeof CheckCircle2; label: string; color: string }> = {
  submitted: { icon: FileEdit, label: "Submitted", color: "text-accent-blue bg-accent-blue/15" },
  approved: { icon: CheckCircle2, label: "Approved", color: "text-emerald-600 dark:text-emerald-400 bg-success/15" },
  "revision-requested": { icon: PencilLine, label: "Revision requested", color: "text-amber-600 dark:text-amber-400 bg-warning/15" },
  paid: { icon: Wallet, label: "Paid onchain", color: "text-accent-violet bg-accent-violet/15" },
};

function formatTimestamp(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function ApprovalHistory({ entries }: { entries: ApprovalHistoryEntry[] }) {
  const sorted = [...entries].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  );

  return (
    <ol className="flex flex-col gap-5">
      {sorted.map((entry, index) => {
        const meta = ACTION_META[entry.action];
        return (
          <li key={entry.id} className="relative flex gap-4 pl-1">
            {index !== sorted.length - 1 && (
              <span className="absolute left-[19px] top-9 h-[calc(100%-4px)] w-px bg-border-subtle" />
            )}
            <span className={cn("relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full", meta.color)}>
              <meta.icon className="h-4 w-4" />
            </span>
            <div className="flex-1 pb-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium">{entry.creatorName}</p>
                <span className="text-xs text-muted-foreground">{meta.label}</span>
              </div>
              <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{entry.note}</p>
              <p className="mt-1 text-xs text-muted-foreground">{formatTimestamp(entry.timestamp)}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
