import { ClipboardList, ShieldCheck, Users2 } from "lucide-react";
import { Container } from "@/components/shared/container";
import { SectionWrapper } from "@/components/sections/section-wrapper";
import { SectionHeading } from "@/components/shared/section-heading";
import { Card } from "@/components/ui/card";
import { HOME_SECTIONS } from "@/constants/sections";

const STEPS = [
  {
    icon: ClipboardList,
    title: "Submit a brief",
    description: "Tell us your goal, budget, and the kind of creators you're looking for.",
  },
  {
    icon: Users2,
    title: "We scope the campaign",
    description: "Our team turns your brief into a campaign brands can review and creators can discover.",
  },
  {
    icon: ShieldCheck,
    title: "Listings appear once approved",
    description: "Public campaign listings show up here as they're published — not before.",
  },
];

/**
 * Replaces the old standalone /projects directory (Task 46) — that page
 * only ever showed an empty-state once its underlying mock data was
 * cleared of fabricated listings (Task 35), so there was no standalone
 * public experience left to maintain. This section keeps the same honest
 * framing — explaining the campaign-listing process, not showcasing
 * completed work that doesn't exist yet — as a permanent part of the
 * homepage instead.
 */
export function ProjectsSection() {
  return (
    <SectionWrapper sectionId={HOME_SECTIONS.projects}>
      <Container>
        <SectionHeading
          eyebrow="For brands"
          title="The work behind every campaign"
          description="Creator League brings brands and creators together to coordinate campaign briefs, content creation, submissions, and approvals."
        />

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
