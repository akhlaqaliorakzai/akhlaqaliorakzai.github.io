import { Link } from "react-router-dom";
import { ArrowUpRight, Clock, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EntityAvatar } from "@/components/shared/entity-avatar";
import { CAMPAIGN_STATUS_META } from "@/constants/status";
import { PLATFORM_ICONS } from "@/constants/platform-icons";
import { ROUTES } from "@/constants/routes";
import type { Project } from "@/types";
import { formatCurrency, formatShortDate, daysUntil } from "@/utils/format";
import { cn } from "@/utils/cn";

export function ProjectCard({ project }: { project: Project }) {
  const statusMeta = CAMPAIGN_STATUS_META[project.status];
  const days = daysUntil(project.deadline);

  return (
    <Link to={ROUTES.projectDetails(project.slug)} className="group block h-full">
      <Card className="flex h-full flex-col gap-4 p-5 transition-all duration-200 sm:gap-5 sm:p-6 group-hover:-translate-y-0.5 group-hover:border-accent-violet/40 group-hover:shadow-[0_0_0_1px_oklch(0.62_0.21_293/25%),0_16px_40px_-20px_oklch(0.62_0.21_293/50%)]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <EntityAvatar name={project.name} size="lg" className="rounded-xl" />
            <div>
              <h3 className="font-semibold leading-tight">{project.name}</h3>
              <span className="text-xs text-muted-foreground">{project.category}</span>
            </div>
          </div>
          <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
        </div>

        <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">
          {project.tagline}
        </p>

        <div className="grid grid-cols-2 gap-3 rounded-lg bg-surface p-3 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Reward pool</p>
            <p className="font-semibold text-foreground">{formatCurrency(project.rewardPool)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Rate / post</p>
            <p className="font-semibold text-foreground">{formatCurrency(project.ratePerPost)}</p>
          </div>
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <Users className="h-3.5 w-3.5" />
            <span>{project.opportunities} spots</span>
          </div>
          <div
            className={cn(
              "flex items-center gap-1.5",
              days <= 3 && project.status !== "closed"
                ? "text-amber-600 dark:text-amber-400"
                : "text-muted-foreground",
            )}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>
              {project.status === "closed" ? "Closed" : days > 0 ? `${days}d left` : "Closing today"}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {project.platforms.slice(0, 3).map((platform) => {
              const Icon = PLATFORM_ICONS[platform];
              return (
                <span
                  key={platform}
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-border bg-surface text-muted-foreground"
                  title={platform}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
              );
            })}
          </div>
          <span className="text-xs text-muted-foreground">Due {formatShortDate(project.deadline)}</span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {project.tags.slice(0, 3).map((tag) => (
            <Badge key={tag} variant="outline" className="text-[11px]">
              {tag}
            </Badge>
          ))}
        </div>

        <div className="mt-auto flex items-center gap-1 text-sm font-medium text-accent-violet opacity-0 transition-opacity group-hover:opacity-100">
          View campaign
          <ArrowUpRight className="h-3.5 w-3.5" />
        </div>
      </Card>
    </Link>
  );
}
