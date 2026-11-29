import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Container } from "@/components/shared/container";
import { SectionWrapper } from "@/components/sections/section-wrapper";
import { SectionHeading } from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CreatorRow } from "@/features/creators/components/creator-row";
import { HOME_SECTIONS } from "@/constants/sections";
import { ROUTES } from "@/constants/routes";
import { useSectionNav } from "@/hooks/use-section-nav";
import { creatorsService } from "@/services/creators.service";
import type { Creator } from "@/types";

export function CreatorLeaderboardSection() {
  const navigateToTarget = useSectionNav();
  const [creators, setCreators] = useState<Creator[] | null>(null);

  useEffect(() => {
    let active = true;
    creatorsService.getTop(6).then((data) => {
      if (active) setCreators(data);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <SectionWrapper sectionId={HOME_SECTIONS.creatorLeaderboard} className="bg-surface/40">
      <Container>
        <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-end">
          <SectionHeading
            eyebrow="This week's league table"
            title="Put the best creators in your corner"
            description="Ranked by reach, engagement, and reliability — not just follower count. Shortlist anyone straight from the table."
          />
          <Button
            variant="secondary"
            onClick={() => navigateToTarget({ type: "route", path: ROUTES.creators })}
            className="shrink-0"
          >
            Browse the league
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="mt-6 flex flex-col gap-2.5 sm:mt-8">
          {creators
            ? creators.map((creator) => <CreatorRow key={creator.id} creator={creator} />)
            : Array.from({ length: 6 }).map((_, index) => (
                <Skeleton key={index} className="h-[68px] rounded-xl" />
              ))}
        </div>
      </Container>
    </SectionWrapper>
  );
}
