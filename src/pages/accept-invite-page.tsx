import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Container } from "@/components/shared/container";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { PageLoader } from "@/components/shared/page-loader";
import { FieldError } from "@/components/shared/field-error";
import { PasswordInput } from "@/components/shared/password-input";
import { useAuth } from "@/app/providers/auth-provider";
import { APP_ROUTES } from "@/constants/app-routes";
import { ROUTES } from "@/constants/routes";
import { authService } from "@/services/auth.service";
import { ApiError } from "@/services/api-client";
import {
  acceptInvitationSchema,
  type AcceptInvitationFormValues,
} from "@/features/auth/types/accept-invitation-schema";
import { useDocumentMeta } from "@/hooks/use-document-meta";

export default function AcceptInvitePage() {
  const { token } = useParams<{ token: string }>();
  const { acceptInvitation } = useAuth();
  const navigate = useNavigate();
  // Static title/description only — the token must never appear in any
  // metadata (no canonical/og:url here either, since this is a one-time,
  // sensitive link that should never be treated as a public destination).
  useDocumentMeta({
    title: "Accept Invitation — Creator League",
    description: "Activate your Creator League brand account.",
    robots: "noindex, nofollow",
  });

  const [preview, setPreview] = useState<{ companyName: string; contactName: string } | null | undefined>(
    undefined,
  );
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AcceptInvitationFormValues>({ resolver: zodResolver(acceptInvitationSchema) });

  useEffect(() => {
    if (!token) return;
    authService
      .getInvitationPreview(token)
      .then((invitation) => setPreview(invitation))
      .catch(() => setPreview(null));
  }, [token]);

  async function onSubmit(values: AcceptInvitationFormValues) {
    if (!token) return;
    setServerError(null);
    try {
      await acceptInvitation(token, values.password);
      toast.success("Your brand account is ready");
      navigate(APP_ROUTES.brand.root, { replace: true });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong. Please try again.";
      setServerError(message);
      toast.error("Couldn't activate your account", { description: message });
    }
  }

  if (preview === undefined) return <PageLoader />;

  if (preview === null) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-6 text-center">
        <h1 className="text-xl font-semibold">This invitation link is invalid or has expired</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          Ask the Creator League team for a new invitation link.
        </p>
        <Button asChild className="mt-2">
          <Link to={ROUTES.home}>Back to homepage</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex min-h-full items-center justify-center py-14 sm:py-20">
      <Container className="max-w-md">
        <Card className="flex flex-col gap-6 p-8 sm:p-10">
          <div className="flex flex-col items-center gap-3 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-accent-violet/15 text-accent-violet">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-semibold tracking-tight">Activate your brand account</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Setting up access for <span className="text-foreground">{preview.companyName}</span>{" "}
                ({preview.contactName}). Choose a password to finish.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="accept-password">Password</Label>
              <PasswordInput
                id="accept-password"
                autoComplete="new-password"
                aria-invalid={!!errors.password}
                aria-required="true"
                aria-describedby={errors.password ? "accept-password-error" : undefined}
                {...register("password")}
              />
              <FieldError id="accept-password-error" message={errors.password?.message} />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="accept-confirm">Confirm password</Label>
              <PasswordInput
                id="accept-confirm"
                autoComplete="new-password"
                aria-invalid={!!errors.confirmPassword}
                aria-required="true"
                aria-describedby={errors.confirmPassword ? "accept-confirm-error" : undefined}
                {...register("confirmPassword")}
              />
              <FieldError id="accept-confirm-error" message={errors.confirmPassword?.message} />
            </div>

            {serverError && <p className="text-sm text-destructive">{serverError}</p>}

            <Button type="submit" size="lg" disabled={isSubmitting} className="mt-2">
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Activate account
            </Button>
          </form>
        </Card>
      </Container>
    </div>
  );
}
