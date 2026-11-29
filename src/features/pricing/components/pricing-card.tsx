import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ROUTES } from "@/constants/routes";
import { useSectionNav } from "@/hooks/use-section-nav";
import { cn } from "@/utils/cn";
import type { PricingPlan } from "@/types";

export function PricingCard({ plan }: { plan: PricingPlan }) {
  const navigateToTarget = useSectionNav();

  return (
    <Card
      className={cn(
        "relative flex flex-col gap-5 p-5 sm:p-6",
        plan.highlighted && "border-accent-violet/50 bg-surface-elevated shadow-[0_0_0_1px_oklch(0.62_0.21_293/30%),0_20px_60px_-24px_oklch(0.62_0.21_293/55%)]",
      )}
    >
      {plan.highlighted && (
        <span className="absolute -top-3 left-6 rounded-full bg-gradient-to-r from-accent-violet to-accent-fuchsia px-3 py-1 text-xs font-semibold text-white">
          Most popular
        </span>
      )}

      <div>
        <h3 className="text-lg font-semibold">{plan.name}</h3>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{plan.description}</p>
      </div>

      <div className="flex items-baseline gap-1">
        <span className="text-4xl font-semibold tracking-tight">{plan.priceLabel}</span>
        {plan.period && <span className="text-sm text-muted-foreground">{plan.period}</span>}
      </div>

      <ul className="flex flex-1 flex-col gap-3">
        {plan.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2.5 text-sm leading-relaxed text-muted-foreground">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent-violet" />
            <span>{feature}</span>
          </li>
        ))}
      </ul>

      <Button
        variant={plan.highlighted ? "primary" : "secondary"}
        onClick={() => navigateToTarget({ type: "route", path: ROUTES.startCampaign })}
      >
        {plan.cta}
      </Button>
    </Card>
  );
}
