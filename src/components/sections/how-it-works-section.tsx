import { FileText, ListChecks, ShieldCheck, Wallet } from "lucide-react";
import { Container } from "@/components/shared/container";
import { SectionWrapper } from "@/components/sections/section-wrapper";
import { SectionHeading } from "@/components/shared/section-heading";
import { HOME_SECTIONS } from "@/constants/sections";

const STEPS = [
  {
    icon: FileText,
    title: "Share your brief",
    description:
      "Set your goal and budget. Our team scopes it into a campaign brief creators can review and apply to.",
  },
  {
    icon: ListChecks,
    title: "Pick your lineup",
    description:
      "Shortlist creators for your campaign. Rates are listed up front, so there's nothing to haggle over.",
  },
  {
    icon: ShieldCheck,
    title: "Approve the content",
    description:
      "Review drafts, request edits, and sign off before anything goes live — every decision stays on record.",
  },
  {
    icon: Wallet,
    title: "Track payment",
    description:
      "Once a deliverable is approved, payment status is recorded and tracked against the creator's wallet.",
  },
] as const;

export function HowItWorksSection() {
  return (
    <SectionWrapper sectionId={HOME_SECTIONS.howItWorks}>
      <Container>
        <SectionHeading
          eyebrow="How it works"
          title="From brief to payout in four moves"
          description="One workspace replaces the spreadsheets, DMs, and wallet screenshots most teams juggle today."
        />

        <div className="relative mt-6 grid gap-5 sm:mt-8 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
          <div className="pointer-events-none absolute left-0 right-0 top-[26px] hidden h-px bg-border-subtle lg:block" />
          {STEPS.map((step, index) => (
            <div key={step.title} className="relative flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <span className="relative z-10 flex h-13 w-13 items-center justify-center rounded-xl border border-border bg-surface-elevated text-accent-violet">
                  <step.icon className="h-5 w-5" />
                </span>
                <span className="text-sm font-semibold text-muted-foreground">
                  Step {index + 1}
                </span>
              </div>
              <h3 className="text-lg font-semibold">{step.title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{step.description}</p>
            </div>
          ))}
        </div>
      </Container>
    </SectionWrapper>
  );
}
