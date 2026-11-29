import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Container } from "@/components/shared/container";
import { SectionWrapper } from "@/components/sections/section-wrapper";
import { SectionHeading } from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ProjectCard } from "@/features/projects/components/project-card";
import { HOME_SECTIONS } from "@/constants/sections";
import { ROUTES } from "@/constants/routes";
import { useSectionNav } from "@/hooks/use-section-nav";
import { projectsService } from "@/services/projects.service";
import type { Project } from "@/types";

export function FeaturedProjectsSection() {
  const navigateToTarget = useSectionNav();
  const [projects, setProjects] = useState<Project[] | null>(null);

  useEffect(() => {
    let active = true;
    projectsService.getFeatured().then((data) => {
      if (active) setProjects(data);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <SectionWrapper sectionId={HOME_SECTIONS.featuredProjects}>
      <Container>
        <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-end">
          <SectionHeading
            eyebrow="Featured campaigns"
            title="Live campaigns worth your feed"
            description="A snapshot of projects actively recruiting creators this week, ranked by reward pool and urgency."
          />
          <Button
            variant="secondary"
            onClick={() => navigateToTarget({ type: "route", path: ROUTES.projects })}
            className="shrink-0"
          >
            View all projects
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="mt-6 grid gap-4 sm:mt-8 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
          {projects
            ? projects.map((project) => <ProjectCard key={project.id} project={project} />)
            : Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-80 rounded-xl" />
              ))}
        </div>
      </Container>
    </SectionWrapper>
  );
}
