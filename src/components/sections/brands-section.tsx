import { ArrowRight, CheckCircle2, FileText, MessagesSquare, Settings2 } from "lucide-react";
import { Container } from "@/components/shared/container";
import { SectionWrapper } from "@/components/sections/section-wrapper";
import { SectionHeading } from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { HOME_SECTIONS } from "@/constants/sections";
import { ROUTES } from "@/constants/routes";
import { useSectionNav } from "@/hooks/use-section-nav";

const JOURNEY = [
  {
    icon: FileText,
    title: "Send us your brief",
    description: "Tell us about your campaign through the Start a Campaign form — no account required to reach out.",
  },
  {
    icon: MessagesSquare,
    title: "We review and talk it through",
    description: "Our team follows up to discuss your goals, budget, and the kind of creators you have in mind.",
  },
  {
    icon: Settings2,
    title: "We set up and manage the campaign",
    description: "Once requirements are agreed, our team handles campaign setup and the creator lineup on your behalf.",
  },
  {
    icon: CheckCircle2,
    title: "You review content, when enabled",
    description: "On campaigns where brand review is turned on, you'll see and approve creator submissions before anything ships.",
  },
] as const;

export function BrandsSection() {
  const navigateToTarget = useSectionNav();

  return (
    <SectionWrapper sectionId={HOME_SECTIONS.brands}>
      <Container>
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-12">
          <div className="flex flex-col justify-center gap-5">
            <SectionHeading
              eyebrow="For Brands"
              title="Turn your campaign ideas into creator partnerships."
              description="Creator League's team scopes and manages your campaign for you, working with creators who've already been through our profile review — so you're not left coordinating it alone."
            />
            <Button
              size="lg"
              onClick={() => navigateToTarget({ type: "route", path: ROUTES.startCampaign })}
              className="w-fit"
            >
              Start a Campaign
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>

          <ol className="flex flex-col gap-5">
            {JOURNEY.map((step, index) => (
              <li key={step.title} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-violet/15 text-accent-violet">
                  <step.icon className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-semibold">
                    <span className="mr-2 text-muted-foreground">{index + 1}.</span>
                    {step.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{step.description}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Container>
    </SectionWrapper>
  );
}
