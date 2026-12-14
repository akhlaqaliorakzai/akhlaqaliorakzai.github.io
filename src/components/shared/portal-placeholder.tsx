import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface PortalPlaceholderProps {
  title: string;
  description: string;
  icon: LucideIcon;
  milestone?: string;
}

/**
 * Shared shell for `/app/*` pages that exist as real, routed, role-guarded
 * pages but don't have a real feature behind them yet — distinct from
 * `EmptyState` (used for "no results" within a working feature). Each
 * portal page is its own file so it can be replaced individually as
 * `docs/IMPLEMENTATION_ROADMAP.md`'s later phases land, without touching
 * routing.
 */
export function PortalPlaceholder({
  title,
  description,
  icon: Icon,
  milestone = "a later milestone",
}: PortalPlaceholderProps) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-border px-6 py-20 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-elevated text-accent-violet">
        <Icon className="h-5 w-5" />
      </span>
      <div>
        <p className="text-lg font-semibold">{title}</p>
        <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      </div>
      <Badge variant="outline">Coming in {milestone}</Badge>
    </div>
  );
}
