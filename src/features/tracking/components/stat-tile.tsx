import type { LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { cn } from "@/utils/cn";

interface StatTileProps {
  icon: LucideIcon;
  label: string;
  value: string;
  sublabel?: string;
  /**
   * Optional — when given, the whole tile becomes a link to an existing
   * route. Every existing caller that doesn't pass this renders exactly as
   * before (a plain, non-interactive Card), so this is purely additive.
   */
  href?: string;
}

const TILE_CONTENT_CLASS = "flex flex-col gap-3 p-5";

function TileBody({ icon: Icon, label, value, sublabel }: Omit<StatTileProps, "href">) {
  return (
    <>
      <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-violet/15 text-accent-violet">
          <Icon className="h-4 w-4" />
        </span>
        {label}
      </div>
      <div>
        <p className="text-2xl font-semibold tabular-nums tracking-tight">{value}</p>
        {sublabel && <p className="text-xs text-muted-foreground">{sublabel}</p>}
      </div>
    </>
  );
}

export function StatTile({ icon, label, value, sublabel, href }: StatTileProps) {
  if (href) {
    return (
      <Link
        to={href}
        className={cn(
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl",
        )}
      >
        <Card
          className={cn(
            TILE_CONTENT_CLASS,
            "transition-colors hover:border-accent-violet/40 hover:bg-surface-elevated/60 cursor-pointer",
          )}
        >
          <TileBody icon={icon} label={label} value={value} sublabel={sublabel} />
        </Card>
      </Link>
    );
  }

  return (
    <Card className={TILE_CONTENT_CLASS}>
      <TileBody icon={icon} label={label} value={value} sublabel={sublabel} />
    </Card>
  );
}
