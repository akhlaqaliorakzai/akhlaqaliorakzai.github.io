import { Container } from "@/components/shared/container";
import { SectionWrapper } from "@/components/sections/section-wrapper";
import { SectionHeading } from "@/components/shared/section-heading";
import { PricingCard } from "@/features/pricing/components/pricing-card";
import { HOME_SECTIONS } from "@/constants/sections";
import { PRICING_PLANS } from "@/data/pricing";

export function PricingSection() {
  return (
    <SectionWrapper sectionId={HOME_SECTIONS.pricing}>
      <Container>
        <SectionHeading
          align="center"
          fullWidth
          eyebrow="Simple pricing"
          title="Pay for what you launch, not what you browse"
          description="Start free to scout the league. Upgrade when you're ready to run campaigns at volume."
        />

        <div className="mt-6 grid gap-4 sm:mt-8 lg:grid-cols-3 lg:gap-5">
          {PRICING_PLANS.map((plan) => (
            <PricingCard key={plan.id} plan={plan} />
          ))}
        </div>
      </Container>
    </SectionWrapper>
  );
}
