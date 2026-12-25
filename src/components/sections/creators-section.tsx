import { ArrowRight, BadgeCheck, LineChart, UserPlus } from "lucide-react";
import { Container } from "@/components/shared/container";
import { SectionWrapper } from "@/components/sections/section-wrapper";
import { SectionHeading } from "@/components/shared/section-heading";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { HOME_SECTIONS } from "@/constants/sections";
import { ROUTES } from "@/constants/routes";
import { useSectionNav } from "@/hooks/use-section-nav";

const STEPS = [
  {
    icon: UserPlus,
    title: "Create your profile",
    description: "Register as a creator and connect the platforms you post on.",
  },
  {
    icon: BadgeCheck,
    title: "Get reviewed",
    description: "Our team reviews new profiles before they're eligible for campaigns.",
  },
  {
    icon: LineChart,
    title: "Build a real track record",
    description: "Ranking and performance history build up from campaigns you actually run — not day one.",
  },
];

/**
 * Replaces the old standalone /creators directory (Task 46) — same
 * reasoning as projects-section.tsx. No public, searchable creator
 * directory exists; this explains the real Creator Portal functionality
 * (apply, submit work, track review/payment status) without implying one
 * does.
 */
export function CreatorsSection() {
  const navigateToTarget = useSectionNav();

  return (
    <SectionWrapper sectionId={HOME_SECTIONS.creators} className="bg-surface/40">
      <Container>
        <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-end">
          <SectionHeading
            eyebrow="For creators"
            title="Great campaigns start with great creators"
            description="Creator League gives creators a place to discover campaign opportunities, apply to participate, submit their work, and follow review and payment-status updates."
          />
          <Button
            size="lg"
            onClick={() => navigateToTarget({ type: "route", path: ROUTES.join })}
            className="shrink-0"
          >
            Join as a Creator
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="mt-6 grid gap-4 sm:mt-8 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
          {STEPS.map((step) => (
            <Card key={step.title} className="flex flex-col gap-3 p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-violet/15 text-accent-violet">
                <step.icon className="h-5 w-5" />
              </span>
              <h3 className="font-semibold">{step.title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{step.description}</p>
            </Card>
          ))}
        </div>
      </Container>
    </SectionWrapper>
  );
}
