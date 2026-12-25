import { Link, useNavigate } from "react-router-dom";
import { Container } from "@/components/shared/container";
import { Card } from "@/components/ui/card";
import { CreatorRegisterForm } from "@/features/auth/components/creator-register-form";
import { GoogleSignInButton } from "@/features/auth/components/google-sign-in-button";
import { useAuthProviders } from "@/features/auth/hooks/use-auth-providers";
import { useAuth } from "@/app/providers/auth-provider";
import { APP_ROUTES } from "@/constants/app-routes";
import { ROUTES } from "@/constants/routes";
import { useDocumentMeta } from "@/hooks/use-document-meta";

export default function JoinPage() {
  const { loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const providers = useAuthProviders();
  useDocumentMeta({
    title: "Join as a Creator — Creator League",
    description:
      "Create a Creator League creator account. Brands are onboarded by invitation from our team, not self-registration.",
    robots: "noindex, follow",
  });

  async function handleGoogleCredential(idToken: string) {
    await loginWithGoogle(idToken);
    navigate(APP_ROUTES.creator.root, { replace: true });
  }

  return (
    <div className="flex min-h-full items-center justify-center py-14 sm:py-20">
      <Container className="max-w-xl">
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

        <Card className="flex flex-col gap-6 p-8 sm:p-10">
          <div className="flex flex-col gap-3">
            <GoogleSignInButton
              onCredential={handleGoogleCredential}
              backendEnabled={providers?.google.enabled}
              backendReason={providers?.google.reason}
            />
            <p className="text-center text-xs text-muted-foreground">
              Google only handles sign-in — you'll still need to add your required X profile right
              after, before the rest of your portal unlocks.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-border-subtle" />
            <span className="text-xs text-muted-foreground">or sign up with email</span>
            <div className="h-px flex-1 bg-border-subtle" />
          </div>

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
