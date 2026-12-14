import { Link } from "react-router-dom";
import { Container } from "@/components/shared/container";
import { Card } from "@/components/ui/card";
import { CreatorRegisterForm } from "@/features/auth/components/creator-register-form";
import { ROUTES } from "@/constants/routes";

export default function JoinPage() {
  return (
    <div className="py-14 sm:py-20">
      <Container className="max-w-md">
        <div className="mb-8 text-center">
          <span className="text-xs font-medium uppercase tracking-wider text-accent-violet">
            Join as a creator
          </span>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            Create your creator account
          </h1>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">
            An X profile is required. Optional platforms can be added from your profile after you
            sign up.
          </p>
        </div>

        <Card className="p-6 sm:p-8">
          <CreatorRegisterForm />
        </Card>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link to={ROUTES.login} className="font-medium text-accent-violet hover:underline">
            Sign in
          </Link>
          . Representing a brand?{" "}
          <Link to={ROUTES.startCampaign} className="font-medium text-accent-violet hover:underline">
            Get in touch
          </Link>
          .
        </p>
      </Container>
    </div>
  );
}
