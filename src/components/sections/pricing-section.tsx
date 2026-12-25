import { Container } from "@/components/shared/container";
import { SectionWrapper } from "@/components/sections/section-wrapper";
import { SectionHeading } from "@/components/shared/section-heading";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { HOME_SECTIONS } from "@/constants/sections";
import { ROUTES } from "@/constants/routes";
import { useSectionNav } from "@/hooks/use-section-nav";

/**
 * Task 46: deliberately non-committal. The client hasn't confirmed a
 * charging model, so this never states whether a commission, management
 * fee, or subscription applies (in either direction — not even "none
 * today"), never presents pricing factors (creator count, deliverables,
 * duration) as established billing rules, and never offers a calculator
 * or package selector. It only points brands at the real, existing
 * Campaign Inquiry workflow (/start-campaign) to discuss requirements
 * directly.
 */
export function PricingSection() {
  const navigateToTarget = useSectionNav();

  return (
    <SectionWrapper sectionId={HOME_SECTIONS.pricing}>
      <Container>
        <SectionHeading
          align="center"
          fullWidth
          eyebrow="Campaign pricing"
          title="Let's find the right approach for your campaign"
          description="Every campaign starts with understanding what the brand wants to achieve. Get in touch with Creator League to discuss your campaign requirements."
        />

        <Card className="mx-auto mt-6 flex max-w-xl flex-col items-center gap-4 p-6 text-center sm:mt-8 sm:p-8">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Submit a campaign inquiry and our team will follow up to talk through what you're
            trying to accomplish.
          </p>
          <Button size="lg" onClick={() => navigateToTarget({ type: "route", path: ROUTES.startCampaign })}>
            Discuss Your Campaign
          </Button>
        </Card>
      </Container>
    </SectionWrapper>
  );
}
