import { Loader2, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  /**
   * Shows a spinner on the action button and disables it — used by the
   * reliability-pass "Retry" action so a retry click gives immediate
   * feedback instead of the block silently vanishing and reappearing.
   * Optional and defaults to false, so every existing "no results" caller
   * of this component is unaffected.
   */
  isActionLoading?: boolean;
}

export function EmptyState({ icon: Icon, title, description, actionLabel, onAction, isActionLoading }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-border py-16 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-elevated text-muted-foreground">
        <Icon className="h-5 w-5" />
      </span>
      <div>
        <p className="font-medium">{title}</p>
        <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">{description}</p>
      </div>
      {actionLabel && onAction && (
        <Button variant="secondary" size="sm" onClick={onAction} disabled={isActionLoading}>
          {isActionLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
