import { HeroSection } from "@/components/sections/hero-section";
import { FeaturedProjectsSection } from "@/components/sections/featured-projects-section";
import { CreatorLeaderboardSection } from "@/components/sections/creator-leaderboard-section";
import { HowItWorksSection } from "@/components/sections/how-it-works-section";
import { CampaignPerformanceSection } from "@/components/sections/campaign-performance-section";
import { BenefitsSection } from "@/components/sections/benefits-section";
import { PricingSection } from "@/components/sections/pricing-section";
import { FaqSection } from "@/components/sections/faq-section";
import { FinalCtaSection } from "@/components/sections/final-cta-section";
import { useConsumeScrollTarget } from "@/hooks/use-consume-scroll-target";

export default function HomePage() {
  useConsumeScrollTarget();

  return (
    <>
      <HeroSection />
      <FeaturedProjectsSection />
      <CreatorLeaderboardSection />
      <HowItWorksSection />
      <CampaignPerformanceSection />
      <BenefitsSection />
      <PricingSection />
      <FaqSection />
      <FinalCtaSection />
    </>
  );
}
