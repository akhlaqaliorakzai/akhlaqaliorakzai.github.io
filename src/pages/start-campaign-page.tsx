import { Link } from "react-router-dom";
import { Container } from "@/components/shared/container";
import { CampaignIntakeForm } from "@/features/campaigns/components/campaign-intake-form";
import { ROUTES } from "@/constants/routes";
import { useDocumentMeta } from "@/hooks/use-document-meta";

/**
 * For brands only — a lead-capture form, not an account registration path
 * (see campaign-intake.service.ts). Creators who land here looking to join
 * are pointed to the real registration flow at /join instead of filling
 * out a form that was never going to create them an account.
 */
export default function StartCampaignPage() {
  useDocumentMeta({
    title: "Start a Campaign — Creator League",
    description:
      "Tell Creator League about your brand's campaign goals. Submitting sends an inquiry for our team to review — it doesn't create a campaign or guarantee a response.",
    canonicalPath: "/start-campaign",
    openGraph: true,
  });

  return (
    <div className="py-14 sm:py-20">
      <Container className="max-w-2xl">
        <div className="text-center">
          <span className="text-xs font-medium uppercase tracking-wider text-accent-violet">
            Start a campaign
          </span>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            Tell us what you're building
          </h1>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">
            For brands planning a creator marketing campaign. Tell us your goals, and we'll
            discuss pricing and a creator lineup with you directly.
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Looking to join as a creator instead?{" "}
            <Link to={ROUTES.join} className="font-medium text-accent-violet hover:underline">
              Sign up here
            </Link>
            .
          </p>
        </div>

        <div className="mt-8">
          <CampaignIntakeForm />
        </div>
      </Container>
    </div>
  );
}
