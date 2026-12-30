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
  /**
   * Renders as the dashboard's single headline metric instead of a
   * secondary stat: a larger value, a larger accent icon tile, and the
   * Card's existing `elevated` treatment (same token as every other
   * elevated surface in the app — see card.tsx) rather than a new style.
   * Defaults to false so every existing caller is unaffected.
   */
  featured?: boolean;
  /**
   * Restrained color signal for a count that genuinely needs the user's
   * attention (e.g. "changes requested") versus a routine informational
   * count — reuses the same semantic tokens `Badge`/other status
   * indicators already use, not a new color. Defaults to "default", which
   * renders identically to every existing caller.
   */
  tone?: "default" | "warning" | "destructive";
}

const TONE_CLASSES: Record<NonNullable<StatTileProps["tone"]>, string> = {
  default: "bg-accent-violet/15 text-accent-violet",
  warning: "bg-warning/15 text-amber-700 dark:text-amber-300",
  destructive: "bg-destructive/15 text-destructive",
};

function TileBody({
  icon: Icon,
  label,
  value,
  sublabel,
  featured,
  tone = "default",
}: Omit<StatTileProps, "href" | "featured" | "tone"> & { featured: boolean; tone?: StatTileProps["tone"] }) {
  return (
    <>
      <div className={cn("flex items-center text-muted-foreground", featured ? "gap-3 text-sm" : "gap-2.5 text-sm")}>
        <span
          className={cn(
            "flex shrink-0 items-center justify-center rounded-full",
            featured ? "h-11 w-11" : "h-8 w-8",
            featured && tone === "default"
              ? "bg-gradient-to-br from-accent-violet/25 to-accent-blue/15 text-accent-violet"
              : TONE_CLASSES[tone ?? "default"],
          )}
        >
          <Icon className={featured ? "h-5 w-5" : "h-4 w-4"} />
        </span>
        {label}
      </div>
      <div>
        <p className={cn("font-semibold tabular-nums tracking-tight", featured ? "text-4xl sm:text-5xl" : "text-2xl")}>
          {value}
        </p>
        {sublabel && <p className="text-xs text-muted-foreground">{sublabel}</p>}
      </div>
    </>
  );
}

export function StatTile({ icon, label, value, sublabel, href, featured = false, tone = "default" }: StatTileProps) {
  const contentClass = cn("flex flex-col gap-3", featured ? "p-6 sm:p-7" : "p-5");

  if (href) {
    return (
      <Link
        to={href}
        className={cn(
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl",
          featured && "block",
        )}
      >
        <Card
          elevated={featured}
          className={cn(contentClass, "transition-colors hover:border-accent-violet/40 hover:bg-surface-elevated/60 cursor-pointer")}
        >
          <TileBody icon={icon} label={label} value={value} sublabel={sublabel} featured={featured} tone={tone} />
        </Card>
      </Link>
    );
  }

  return (
    <Card elevated={featured} className={contentClass}>
      <TileBody icon={icon} label={label} value={value} sublabel={sublabel} featured={featured} tone={tone} />
    </Card>
  );
}
