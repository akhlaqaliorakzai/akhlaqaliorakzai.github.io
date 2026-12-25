import { ArrowRight, ClipboardCheck, Eye, Wallet } from "lucide-react";
import { Container } from "@/components/shared/container";
import { SectionWrapper } from "@/components/sections/section-wrapper";
import { SectionHeading } from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { HOME_SECTIONS } from "@/constants/sections";
import { ROUTES } from "@/constants/routes";
import { useSectionNav } from "@/hooks/use-section-nav";

const CAPABILITIES = [
  {
    icon: Eye,
    title: "Content review, on record",
    description: "Every submission, revision request, and approval decision stays attached to the campaign.",
  },
  {
    icon: Wallet,
    title: "Payment status tracked",
    description: "Creators and brands can see where each payment stands as it's recorded.",
  },
  {
    icon: ClipboardCheck,
    title: "Real stats where they exist",
    description: "YouTube subscriber and view counts sync directly; other platforms are self-reported and reviewed by our team.",
  },
];

export function CampaignPerformanceSection() {
  const navigateToTarget = useSectionNav();

  return (
    <SectionWrapper sectionId={HOME_SECTIONS.campaignPerformance}>
      <Container>
        <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-end">
          <SectionHeading
            eyebrow="Tracking"
            title="What campaign tracking actually covers"
            description="There's no public, campaign-wide live dashboard yet — tracking today means a clear approval and payment-status record inside each campaign."
          />
          <Button
            variant="secondary"
            onClick={() => navigateToTarget({ type: "route", path: ROUTES.tracking })}
            className="shrink-0"
          >
            Learn more about tracking
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="mt-6 grid gap-4 sm:mt-8 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
          {CAPABILITIES.map((item) => (
            <Card key={item.title} className="flex flex-col gap-3 p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-violet/15 text-accent-violet">
                <item.icon className="h-5 w-5" />
              </span>
              <h3 className="font-semibold">{item.title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{item.description}</p>
            </Card>
          ))}
        </div>
      </Container>
    </SectionWrapper>
  );
}
