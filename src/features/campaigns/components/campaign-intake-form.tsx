import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { BrandIntakeForm } from "@/features/campaigns/components/brand-intake-form";
import { CreatorIntakeForm } from "@/features/campaigns/components/creator-intake-form";
import { cn } from "@/utils/cn";

type Role = "brand" | "creator";

export function CampaignIntakeForm() {
  const [role, setRole] = useState<Role>("brand");
  const [referenceId, setReferenceId] = useState<string | null>(null);

  if (referenceId) {
    return (
      <Card className="flex flex-col items-center gap-4 p-10 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-success/15 text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-7 w-7" />
        </span>
        <h2 className="text-xl font-semibold">Request received</h2>
        <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
          Reference <span className="font-mono text-foreground">{referenceId}</span>. We reply
          within two business days — this is a frontend demo, so no request was actually sent.
        </p>
        <Button
          variant="secondary"
          onClick={() => {
            setReferenceId(null);
          }}
        >
          Submit another request
        </Button>
      </Card>
    );
  }

  return (
    <Card className="p-6 sm:p-8">
      <div className="mb-6 grid grid-cols-2 gap-1 rounded-full border border-border bg-surface p-1">
        {(["brand", "creator"] as const).map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => setRole(option)}
            className={cn(
              "cursor-pointer rounded-full py-2.5 text-sm font-medium transition-colors",
              role === option
                ? "bg-gradient-to-r from-accent-violet to-accent-fuchsia text-white"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option === "brand" ? "I'm a brand" : "I'm a creator"}
          </button>
        ))}
      </div>

      {role === "brand" ? (
        <BrandIntakeForm onSuccess={setReferenceId} />
      ) : (
        <CreatorIntakeForm onSuccess={setReferenceId} />
      )}
    </Card>
  );
}
