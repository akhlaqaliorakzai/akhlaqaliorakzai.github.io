import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, CheckCircle2, Compass, FileText, ListChecks, ShieldCheck, Wallet } from "lucide-react";
import { Container } from "@/components/shared/container";
import { Button } from "@/components/ui/button";
import { HOME_SECTIONS } from "@/constants/sections";
import { ROUTES } from "@/constants/routes";
import { useSectionNav } from "@/hooks/use-section-nav";

const CAPABILITIES = [
  { icon: ListChecks, label: "Rates listed up front", description: "No DM negotiating" },
  { icon: ShieldCheck, label: "Every approval on record", description: "Nothing ships without sign-off" },
  { icon: Wallet, label: "Payment status tracked", description: "Self-custody wallets, no chasing" },
];

const WORKFLOW_STEPS = [
  { icon: FileText, label: "Brief submitted" },
  { icon: ListChecks, label: "Creators shortlisted" },
  { icon: ShieldCheck, label: "Content approved" },
  { icon: Wallet, label: "Payment status tracked" },
];

export function HeroSection() {
  const navigateToTarget = useSectionNav();
  // framer-motion's own hook for this — already a dependency, no new one
  // added. `initial={false}` tells it to skip animating from the "from"
  // state entirely and just render at the final values immediately.
  const shouldReduceMotion = useReducedMotion();

  return (
    <section
      id={HOME_SECTIONS.hero}
      data-scroll-section
      className="relative overflow-hidden pt-14 pb-10 sm:pt-20 sm:pb-14 lg:pt-24 lg:pb-16"
    >
      <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_60%_60%_at_50%_0%,black,transparent)]" />
      <div className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-accent-violet/25 blur-[100px]" />
      <div className="pointer-events-none absolute -right-20 top-40 h-80 w-80 rounded-full bg-accent-fuchsia/20 blur-[110px]" />

      <Container className="relative grid gap-16 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          className="flex flex-col gap-7"
        >
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-muted-foreground">
            Built for Web3 brands &amp; creators
          </span>

          <h1 className="text-balance text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
            Run creator campaigns{" "}
            <span className="text-gradient">without the spreadsheet chaos</span>
          </h1>

          <p className="text-gradient text-balance text-sm font-semibold italic sm:text-base">
            We grow block by block.
          </p>

          <p className="max-w-xl text-balance text-lg leading-relaxed text-muted-foreground">
            Builder is a workspace for brands and creators to run Web3 creator campaigns — pick a
            lineup, review and approve content, and keep payment status in one place, instead of
            spreadsheets, DMs, and wallet screenshots.
          </p>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button size="lg" onClick={() => navigateToTarget({ type: "route", path: ROUTES.startCampaign })}>
              Start a campaign
              <ArrowRight className="h-4 w-4" />
            </Button>
            <Button
              size="lg"
              variant="secondary"
              onClick={() => navigateToTarget({ type: "section", sectionId: HOME_SECTIONS.projects })}
            >
              <Compass className="h-4 w-4" />
              Explore projects
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-4 pt-6 sm:grid-cols-3">
            {CAPABILITIES.map((item) => (
              <div key={item.label} className="flex items-start gap-2.5 border-l border-border-subtle pl-4">
                <item.icon className="mt-0.5 h-4 w-4 shrink-0 text-accent-violet" />
                <div className="flex flex-col">
                  <span className="text-sm font-medium leading-tight">{item.label}</span>
                  <span className="text-xs text-muted-foreground">{item.description}</span>
                </div>
              </div>
            ))}
          </div>
        </motion.div>

        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.7, ease: "easeOut", delay: 0.15 }}
          className="relative"
        >
          <div className="animate-float pointer-events-none absolute -right-6 -top-8 h-16 w-16 rounded-xl bg-gradient-to-br from-accent-blue to-accent-violet opacity-80 [animation-delay:1s]" />
          <div className="animate-float pointer-events-none absolute -bottom-10 -left-6 h-12 w-12 rounded-full bg-gradient-to-br from-accent-fuchsia to-accent-violet opacity-70" />

          <div className="border-gradient relative rounded-xl p-6 shadow-2xl">
            <p className="text-sm text-muted-foreground">How a campaign moves through Builder</p>

            <div className="mt-6 flex flex-col gap-4">
              {WORKFLOW_STEPS.map((step, index) => (
                <div key={step.label} className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-violet/15 text-accent-violet">
                    <step.icon className="h-4 w-4" />
                  </span>
                  <span className="flex-1 text-sm font-medium">{step.label}</span>
                  {index < WORKFLOW_STEPS.length - 1 ? (
                    <span className="h-px w-6 shrink-0 bg-border-subtle" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-accent-violet" />
                  )}
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      </Container>
    </section>
  );
}
