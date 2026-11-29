import { useMemo, useState } from "react";
import { SearchX } from "lucide-react";
import { Container } from "@/components/shared/container";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ProjectCard } from "@/features/projects/components/project-card";
import { ProjectFilters, type ProjectFiltersState } from "@/features/projects/components/project-filters";
import { useProjects } from "@/features/projects/hooks/use-projects";
import type { Project } from "@/types";

const DEFAULT_FILTERS: ProjectFiltersState = {
  search: "",
  category: "All",
  platform: "All",
  status: "All",
  sort: "featured",
};

const PAGE_SIZE = 6;

function sortProjects(projects: Project[], sort: ProjectFiltersState["sort"]): Project[] {
  const sorted = [...projects];
  switch (sort) {
    case "deadline":
      return sorted.sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime());
    case "reward-high":
      return sorted.sort((a, b) => b.rewardPool - a.rewardPool);
    case "reward-low":
      return sorted.sort((a, b) => a.rewardPool - b.rewardPool);
    case "newest":
      return sorted.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    default:
      return sorted.sort((a, b) => {
        if (a.featured === b.featured) {
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        }
        return a.featured ? -1 : 1;
      });
  }
}

export default function ProjectsPage() {
  const [filters, setFilters] = useState<ProjectFiltersState>(DEFAULT_FILTERS);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const { data, loading } = useProjects({
    search: filters.search,
    category: filters.category,
    platform: filters.platform,
    status: filters.status,
  });

  const sorted = useMemo(() => sortProjects(data, filters.sort), [data, filters.sort]);
  const visible = sorted.slice(0, visibleCount);

  function handleFiltersChange(next: ProjectFiltersState) {
    setFilters(next);
    setVisibleCount(PAGE_SIZE);
  }

  function handleReset() {
    setFilters(DEFAULT_FILTERS);
    setVisibleCount(PAGE_SIZE);
  }

  return (
    <div className="py-14 sm:py-20">
      <Container>
        <div className="max-w-2xl">
          <span className="text-xs font-medium uppercase tracking-wider text-accent-violet">
            Projects marketplace
          </span>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            Find a campaign worth your next post
          </h1>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">
            Every listing shows its reward pool, rate per post, and requirements up front — apply
            directly to the ones that fit your audience.
          </p>
        </div>

        <div className="mt-10 rounded-2xl border border-border bg-surface/60 p-5">
          <ProjectFilters
            value={filters}
            onChange={handleFiltersChange}
            onReset={handleReset}
            resultCount={sorted.length}
          />
        </div>

        <div className="mt-8">
          {loading ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <Skeleton key={index} className="h-80 rounded-xl" />
              ))}
            </div>
          ) : sorted.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title="No projects match those filters"
              description="Try widening your search or resetting filters to see everything that's currently live."
              actionLabel="Reset filters"
              onAction={handleReset}
            />
          ) : (
            <>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {visible.map((project) => (
                  <ProjectCard key={project.id} project={project} />
                ))}
              </div>

              {visibleCount < sorted.length && (
                <div className="mt-10 flex justify-center">
                  <Button variant="secondary" onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}>
                    Load more projects
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </Container>
    </div>
  );
}
