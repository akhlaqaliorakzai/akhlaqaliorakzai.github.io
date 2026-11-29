import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Calendar, Coins, Layers, Target, Users } from "lucide-react";
import { Container } from "@/components/shared/container";
import { EntityAvatar } from "@/components/shared/entity-avatar";
import { PageLoader } from "@/components/shared/page-loader";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ProjectCard } from "@/features/projects/components/project-card";
import { ProjectApplicationDialog } from "@/features/projects/components/project-application-dialog";
import { CAMPAIGN_STATUS_META } from "@/constants/status";
import { PLATFORM_ICONS } from "@/constants/platform-icons";
import { ROUTES } from "@/constants/routes";
import { projectsService } from "@/services/projects.service";
import type { Project } from "@/types";
import { formatCurrency, formatDate } from "@/utils/format";

export default function ProjectDetailsPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [project, setProject] = useState<Project | null | undefined>(undefined);
  const [related, setRelated] = useState<Project[]>([]);

  useEffect(() => {
    if (!slug) return;
    let active = true;

    projectsService.getBySlug(slug).then(async (found) => {
      if (!active) return;
      setProject(found ?? null);
      if (found) {
        const relatedProjects = await projectsService.getRelated(found);
        if (active) setRelated(relatedProjects);
      }
    });

    return () => {
      active = false;
    };
  }, [slug]);

  if (project === undefined) return <PageLoader />;

  if (project === null) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
        <h1 className="text-2xl font-semibold">Project not found</h1>
        <p className="text-muted-foreground">This campaign may have been removed or renamed.</p>
        <button
          onClick={() => navigate(ROUTES.projects)}
          className="cursor-pointer text-sm font-medium text-accent-violet hover:underline"
        >
          Back to projects
        </button>
      </div>
    );
  }

  const statusMeta = CAMPAIGN_STATUS_META[project.status];

  return (
    <div className="py-12 sm:py-16">
      <Container>
        <Link
          to={ROUTES.projects}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to projects
        </Link>

        <div className="mt-6 flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-4">
            <EntityAvatar name={project.name} size="xl" className="rounded-2xl" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{project.name}</h1>
                <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
              </div>
              <p className="mt-1 text-base leading-relaxed text-muted-foreground">{project.tagline}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Badge variant="violet">{project.category}</Badge>
                <Badge variant="outline">{project.chain}</Badge>
                {project.tags.map((tag) => (
                  <Badge key={tag} variant="outline">
                    {tag}
                  </Badge>
                ))}
              </div>
            </div>
          </div>

          <ProjectApplicationDialog project={project} />
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_340px]">
          <div className="flex flex-col gap-8">
            <Card className="p-6">
              <h2 className="text-lg font-semibold">Campaign overview</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{project.description}</p>
            </Card>

            <Card className="p-6">
              <h2 className="text-lg font-semibold">Objectives</h2>
              <ul className="mt-4 flex flex-col gap-3">
                {project.objectives.map((objective) => (
                  <li key={objective} className="flex items-start gap-3 text-sm leading-relaxed text-muted-foreground">
                    <Target className="mt-0.5 h-4 w-4 shrink-0 text-accent-violet" />
                    {objective}
                  </li>
                ))}
              </ul>
            </Card>

            <Card className="p-6">
              <h2 className="text-lg font-semibold">Requirements</h2>
              <ul className="mt-4 flex flex-col gap-3">
                {project.requirements.map((requirement) => (
                  <li key={requirement} className="flex items-start gap-3 text-sm leading-relaxed text-muted-foreground">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent-violet" />
                    {requirement}
                  </li>
                ))}
              </ul>
            </Card>

            <Card className="p-6">
              <h2 className="text-lg font-semibold">Eligibility</h2>
              <ul className="mt-4 flex flex-col gap-3">
                {project.eligibility.map((item) => (
                  <li key={item} className="flex items-start gap-3 text-sm leading-relaxed text-muted-foreground">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent-fuchsia" />
                    {item}
                  </li>
                ))}
              </ul>
            </Card>

            <Card className="p-6">
              <h2 className="text-lg font-semibold">Submission instructions</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                {project.submissionInstructions}
              </p>
            </Card>
          </div>

          <div className="flex flex-col gap-5">
            <Card className="flex flex-col gap-4 p-6">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Coins className="h-4 w-4" /> Reward pool
                </span>
                <span className="font-semibold">{formatCurrency(project.rewardPool)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Layers className="h-4 w-4" /> Rate per post
                </span>
                <span className="font-semibold">{formatCurrency(project.ratePerPost)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Users className="h-4 w-4" /> Opportunities
                </span>
                <span className="font-semibold">{project.opportunities} spots</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Calendar className="h-4 w-4" /> Deadline
                </span>
                <span className="font-semibold">{formatDate(project.deadline)}</span>
              </div>

              <div className="mt-2 border-t border-border-subtle pt-4">
                <p className="mb-2 text-xs text-muted-foreground">Supported platforms</p>
                <div className="flex flex-wrap gap-2">
                  {project.platforms.map((platform) => {
                    const Icon = PLATFORM_ICONS[platform];
                    return (
                      <span
                        key={platform}
                        className="flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs text-muted-foreground"
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {platform}
                      </span>
                    );
                  })}
                </div>
              </div>
            </Card>
          </div>
        </div>

        {related.length > 0 && (
          <div className="mt-16">
            <h2 className="text-xl font-semibold">Related projects</h2>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((item) => (
                <ProjectCard key={item.id} project={item} />
              ))}
            </div>
          </div>
        )}
      </Container>
    </div>
  );
}
