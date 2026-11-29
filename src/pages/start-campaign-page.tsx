import { Container } from "@/components/shared/container";
import { CampaignIntakeForm } from "@/features/campaigns/components/campaign-intake-form";

export default function StartCampaignPage() {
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
            Brands get a lineup proposal. Creators get a spot in the next league intake. We reply
            within two business days.
          </p>
        </div>

        <div className="mt-10">
          <CampaignIntakeForm />
        </div>
      </Container>
    </div>
  );
}
