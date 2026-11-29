import { CheckCircle2 } from "lucide-react";
import { Container } from "@/components/shared/container";
import { SectionWrapper } from "@/components/sections/section-wrapper";
import { SectionHeading } from "@/components/shared/section-heading";
import { Card } from "@/components/ui/card";
import { HOME_SECTIONS } from "@/constants/sections";

const BRAND_POINTS = [
  "Skip the follower-count guessing game — every creator is ranked on engagement, reach, and delivery history.",
  "Set your budget once; rates are published up front so there's no back-and-forth negotiating in DMs.",
  "Review and approve every deliverable before it ships, with a full edit history attached to the campaign.",
  "Release payment the moment work is approved — no manual invoices, no chasing wallet addresses.",
];

const CREATOR_POINTS = [
  "Apply to campaigns with transparent requirements and rates, instead of cold-pitching brands blind.",
  "Get paid onchain as soon as your deliverable is approved — not on a 30-day invoice cycle.",
  "Build a ranked profile from real campaign performance, not vanity metrics anyone can inflate.",
  "Track exactly how your posts perform, down to wallet actions attributed to your content.",
];

function BenefitCard({ title, subtitle, points }: { title: string; subtitle: string; points: string[] }) {
  return (
    <Card className="flex flex-col gap-5 p-5 sm:p-6">
      <div>
        <h3 className="text-xl font-semibold">{title}</h3>
        <p className="text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
      </div>
      <ul className="flex flex-col gap-3.5">
        {points.map((point) => (
          <li key={point} className="flex items-start gap-3 text-sm leading-relaxed text-muted-foreground">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent-violet" />
            <span>{point}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function BenefitsSection() {
  return (
    <SectionWrapper sectionId={HOME_SECTIONS.benefits} className="bg-surface/40">
      <Container>
        <SectionHeading
          eyebrow="Built for both sides"
          title="A workspace brands and creators actually want to use"
          description="Most tools in this space serve one side well and treat the other as an afterthought. Creator League is built for the handoff between them."
        />

        <div className="mt-6 grid gap-4 sm:mt-8 lg:grid-cols-2 lg:gap-5">
          <BenefitCard title="For brands" subtitle="Launch campaigns without the spreadsheet chaos" points={BRAND_POINTS} />
          <BenefitCard title="For creators" subtitle="Get discovered, paid, and ranked fairly" points={CREATOR_POINTS} />
        </div>
      </Container>
    </SectionWrapper>
  );
}
