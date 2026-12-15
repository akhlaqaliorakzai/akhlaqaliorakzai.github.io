import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

interface ProfileCompletenessMeterProps {
  value: number;
}

/**
 * A plain 0-100 "how filled in is your profile" display, computed
 * server-side from real fields only (backend/src/modules/creators/creators.routes.ts#computeProfileCompleteness)
 * — never a score, ranking, or eligibility signal.
 */
export function ProfileCompletenessMeter({ value }: ProfileCompletenessMeterProps) {
  return (
    <Card className="flex flex-col gap-2 p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium text-muted-foreground">Profile completeness</h2>
        <span className="text-sm font-semibold">{value}%</span>
      </div>
      <Progress value={value} />
      <p className="text-xs text-muted-foreground">
        Based on your name, country/region, bio, and social links — not a score or ranking.
      </p>
    </Card>
  );
}
