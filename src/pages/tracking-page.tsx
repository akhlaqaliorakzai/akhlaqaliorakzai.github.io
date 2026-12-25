import { CheckCircle2, LogIn, ShieldCheck, Youtube } from "lucide-react";
import { Container } from "@/components/shared/container";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";
import { useSectionNav } from "@/hooks/use-section-nav";
import { useDocumentMeta } from "@/hooks/use-document-meta";

const WHAT_CREATORS_SEE = [
  "Real YouTube subscriber and video counts, synced directly from YouTube's API.",
  "Self-reported stats for other platforms, reviewed by our team before they count toward your profile.",
  "Your own campaign application, submission, and payment-status history.",
];

const WHAT_BRANDS_SEE = [
  "Every deliverable a creator submits, with its full approval and revision history.",
  "Payment status for each creator on the campaign, as it's recorded by our team.",
  "Applications from creators interested in the campaign.",
];

export default function TrackingPage() {
  const navigateToTarget = useSectionNav();
  useDocumentMeta({
    title: "Campaign Tracking — Creator League",
    description:
      "How campaign tracking works on Creator League: a clear, on-record approval and payment-status history for the brand and creator on each campaign, once signed in. There's no public, campaign-wide live dashboard today.",
    canonicalPath: "/tracking",
    openGraph: true,
  });

  return (
    <div className="py-14 sm:py-20">
      <Container className="max-w-3xl">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-accent-violet">
            Campaign tracking
          </span>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            What campaign tracking actually covers
          </h1>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">
            There's no public, campaign-wide live dashboard today — and we'd rather tell you that
            plainly than show you numbers that aren't real. Tracking inside Creator League means a
            clear, on-record approval and payment-status history, visible to the brand and creator
            on each campaign once you're signed in.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2">
          <Card className="flex flex-col gap-4 p-6">
            <div className="flex items-center gap-2.5">
              <Youtube className="h-4 w-4 text-accent-violet" />
              <h2 className="text-lg font-semibold">What creators see</h2>
            </div>
            <ul className="flex flex-col gap-3">
              {WHAT_CREATORS_SEE.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm leading-relaxed text-muted-foreground">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent-violet" />
                  {item}
                </li>
              ))}
            </ul>
          </Card>

          <Card className="flex flex-col gap-4 p-6">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-accent-violet" />
              <h2 className="text-lg font-semibold">What brands see</h2>
            </div>
            <ul className="flex flex-col gap-3">
              {WHAT_BRANDS_SEE.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm leading-relaxed text-muted-foreground">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent-violet" />
                  {item}
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <Card className="mt-6 flex flex-col items-center gap-4 p-6 text-center sm:flex-row sm:justify-between sm:text-left">
          <p className="text-sm leading-relaxed text-muted-foreground">
            All of this lives inside the signed-in Creator and Brand portals — sign in or register
            to see it for your own campaigns.
          </p>
          <div className="flex shrink-0 gap-2">
            <Button variant="secondary" onClick={() => navigateToTarget({ type: "route", path: ROUTES.login })}>
              <LogIn className="h-4 w-4" />
              Sign in
            </Button>
          </div>
        </Card>
      </Container>
    </div>
  );
}
