import { Link } from "react-router-dom";
import { Bookmark, Minus, TrendingDown, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EntityAvatar } from "@/components/shared/entity-avatar";
import { PLATFORM_ICONS } from "@/constants/platform-icons";
import { ROUTES } from "@/constants/routes";
import type { Creator } from "@/types";
import { formatCompactNumber, formatCurrency, formatPercent } from "@/utils/format";
import { cn } from "@/utils/cn";
import { useShortlist } from "@/features/creators/hooks/use-shortlist";

interface CreatorRowProps {
  creator: Creator;
  compact?: boolean;
}

function RankChange({ value }: { value: number }) {
  if (value === 0) {
    return <Minus className="h-3 w-3 text-muted-foreground" />;
  }
  const Icon = value > 0 ? TrendingUp : TrendingDown;
  return (
    <span
      className={cn(
        "flex items-center gap-0.5 text-xs",
        value > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400",
      )}
    >
      <Icon className="h-3 w-3" />
      {Math.abs(value)}
    </span>
  );
}

export function CreatorRow({ creator, compact = false }: CreatorRowProps) {
  const { isShortlisted, toggle } = useShortlist();
  const PlatformIcon = PLATFORM_ICONS[creator.primaryPlatform];
  const shortlisted = isShortlisted(creator.slug);

  return (
    <div className="group flex items-center gap-4 rounded-xl border border-border-subtle bg-surface px-4 py-3.5 transition-colors hover:border-border">
      <div className="flex w-10 flex-col items-center gap-0.5">
        <span className="text-sm font-semibold tabular-nums text-muted-foreground">#{creator.rank}</span>
        <RankChange value={creator.rankChange} />
      </div>

      <Link to={ROUTES.creatorDetails(creator.slug)} className="flex min-w-0 flex-1 items-center gap-3">
        <EntityAvatar name={creator.name} size="md" />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="truncate font-medium leading-tight">{creator.name}</p>
            <PlatformIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          </div>
          <p className="truncate text-xs text-muted-foreground">{creator.handle}</p>
        </div>
      </Link>

      {!compact && (
        <div className="hidden shrink-0 items-center gap-1.5 md:flex">
          {creator.categories.slice(0, 2).map((category) => (
            <Badge key={category} variant="violet" className="text-[11px]">
              {category}
            </Badge>
          ))}
        </div>
      )}

      <div className="hidden shrink-0 text-right sm:block">
        <p className="text-sm font-semibold tabular-nums">{formatCompactNumber(creator.audienceSize)}</p>
        <p className="text-xs text-muted-foreground">reach</p>
      </div>

      <div className="hidden shrink-0 text-right lg:block">
        <p className="text-sm font-semibold tabular-nums">{formatPercent(creator.engagementRate)}</p>
        <p className="text-xs text-muted-foreground">engagement</p>
      </div>

      <div className="shrink-0 text-right">
        <p className="text-sm font-semibold tabular-nums">{formatCurrency(creator.ratePerPost)}</p>
        <p className="text-xs text-muted-foreground">rate / post</p>
      </div>

      <button
        type="button"
        onClick={() => toggle(creator.slug)}
        aria-pressed={shortlisted}
        aria-label={shortlisted ? `Remove ${creator.name} from shortlist` : `Add ${creator.name} to shortlist`}
        className={cn(
          "flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors",
          shortlisted
            ? "border-accent-violet bg-accent-violet/15 text-accent-violet"
            : "border-border text-muted-foreground hover:border-accent-violet/50 hover:text-accent-violet",
        )}
      >
        <Bookmark className={cn("h-4 w-4", shortlisted && "fill-current")} />
      </button>
    </div>
  );
}
