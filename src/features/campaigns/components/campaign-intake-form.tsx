import { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { BrandIntakeForm } from "@/features/campaigns/components/brand-intake-form";
import { ROUTES } from "@/constants/routes";

/**
 * Brand-only (see docs note on StartCampaignPage) — a lead-capture form for
 * brands interested in a campaign, not a registration path. Creators have
 * their own real account registration at /join; this form never creates
 * an account for anyone.
 *
 * `inquiryId` is the real, server-confirmed CampaignInquiry id (Task 37) —
 * only ever set from a genuine HTTP 201 response, never fabricated.
 */
export function CampaignIntakeForm() {
  const [inquiryId, setInquiryId] = useState<string | null>(null);

  if (inquiryId) {
    return (
      <Card className="flex flex-col items-center gap-4 p-10 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-success/15 text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-7 w-7" />
        </span>
        <h2 className="text-xl font-semibold">Inquiry submitted successfully</h2>
        <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
          Thank you for contacting Creator League. Your campaign inquiry has been received and is
          available for review by our team.
        </p>
        <p className="font-mono text-xs text-muted-foreground">Reference {inquiryId}</p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button variant="secondary" onClick={() => setInquiryId(null)}>
            Submit another inquiry
          </Button>
          <Button variant="outline" asChild>
            <Link to={ROUTES.home}>Back to homepage</Link>
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-6 sm:p-8">
      <BrandIntakeForm onSuccess={setInquiryId} />
    </Card>
  );
}
