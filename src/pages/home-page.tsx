import { HeroSection } from "@/components/sections/hero-section";
import { ProjectsSection } from "@/components/sections/projects-section";
import { BrandsSection } from "@/components/sections/brands-section";
import { CreatorsSection } from "@/components/sections/creators-section";
import { HowItWorksSection } from "@/components/sections/how-it-works-section";
import { CampaignPerformanceSection } from "@/components/sections/campaign-performance-section";
import { BenefitsSection } from "@/components/sections/benefits-section";
import { PricingSection } from "@/components/sections/pricing-section";
import { FaqSection } from "@/components/sections/faq-section";
import { FinalCtaSection } from "@/components/sections/final-cta-section";
import { useConsumeScrollTarget } from "@/hooks/use-consume-scroll-target";
import { useDocumentMeta } from "@/hooks/use-document-meta";

export default function HomePage() {
  useConsumeScrollTarget();
  useDocumentMeta({
    title: "Creator League — Creator Marketing & Campaign Management",
    description:
      "Creator League — A workspace for brands and creators to run Web3 creator campaigns: pick a lineup, approve content, and track payment status in one place.",
    canonicalPath: "/",
    openGraph: true,
  });

  return (
    <>
      <HeroSection />
      <ProjectsSection />
      <BrandsSection />
      <CreatorsSection />
      <HowItWorksSection />
      <CampaignPerformanceSection />
      <BenefitsSection />
      <PricingSection />
      <FaqSection />
      <FinalCtaSection />
    </>
  );
}
