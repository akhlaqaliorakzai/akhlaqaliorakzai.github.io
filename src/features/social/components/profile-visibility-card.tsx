import { Eye } from "lucide-react";
import { Card } from "@/components/ui/card";

/**
 * A static, honest explanation of who can actually see what — matching
 * docs/SECURITY_AND_PRIVACY.md §4-5 exactly, not aspirational copy. In
 * particular: the public creator directory (`/creators`) is still
 * illustrative marketing content today, not connected to real accounts
 * (see docs/OPEN_CLIENT_QUESTIONS.md §24) — this card says so plainly
 * rather than implying a public profile exists.
 */
export function ProfileVisibilityCard() {
  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex items-center gap-2">
        <Eye className="h-4 w-4 text-muted-foreground" />
        <h2 className="text-sm font-medium text-muted-foreground">Who can see this</h2>
      </div>
      <ul className="flex flex-col gap-2 text-sm">
        <li>
          <span className="font-medium">Admin</span> — your full profile, social accounts, statistics,
          referrals, wallet, and payment history.
        </li>
        <li>
          <span className="font-medium">Brands</span> — only what's relevant to a campaign you're
          accepted into (your display name and submitted content). Never your country/region,
          wallet, payment, or referral information.
        </li>
        <li>
          <span className="font-medium">Public</span> — nothing from your real profile yet. The public
          creator directory on the marketing site is still illustrative content, not connected to
          real accounts.
        </li>
      </ul>
    </Card>
  );
}
