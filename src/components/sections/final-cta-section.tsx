import { ArrowRight } from "lucide-react";
import { Container } from "@/components/shared/container";
import { SectionWrapper } from "@/components/sections/section-wrapper";
import { Button } from "@/components/ui/button";
import { HOME_SECTIONS } from "@/constants/sections";
import { ROUTES } from "@/constants/routes";
import { useSectionNav } from "@/hooks/use-section-nav";

export function FinalCtaSection() {
  const navigateToTarget = useSectionNav();

  return (
    <SectionWrapper sectionId={HOME_SECTIONS.startCampaign} className="py-16 sm:py-20">
      <Container>
        <div className="border-gradient relative overflow-hidden rounded-2xl px-8 py-14 text-center sm:px-16">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-accent-fuchsia/20 blur-[90px]" />
          <div className="pointer-events-none absolute -left-16 -bottom-16 h-56 w-56 rounded-full bg-accent-blue/20 blur-[90px]" />

          <div className="relative flex flex-col items-center gap-6">
            <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              Tell us what you're building
            </h2>
            <p className="max-w-xl text-balance text-base text-muted-foreground sm:text-lg">
              Brands get a lineup proposal. Creators get a spot in the next league intake. Either
              way, we reply within two business days.
            </p>
            <Button
              size="lg"
              onClick={() => navigateToTarget({ type: "route", path: ROUTES.startCampaign })}
            >
              Start a campaign
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Container>
    </SectionWrapper>
  );
}
