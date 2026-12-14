import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Container } from "@/components/shared/container";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageLoader } from "@/components/shared/page-loader";
import { useAuth } from "@/app/providers/auth-provider";
import { APP_ROUTES } from "@/constants/app-routes";
import { authService } from "@/services/auth.service";
import { ApiError } from "@/services/api-client";
import {
  acceptInvitationSchema,
  type AcceptInvitationFormValues,
} from "@/features/auth/types/accept-invitation-schema";

export default function AcceptInvitePage() {
  const { token } = useParams<{ token: string }>();
  const { acceptInvitation } = useAuth();
  const navigate = useNavigate();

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
      </div>
    );
  }

  return (
    <div className="py-14 sm:py-20">
      <Container className="max-w-md">
        <Card className="flex flex-col gap-6 p-6 sm:p-8">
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
              <Input
                id="accept-password"
                type="password"
                autoComplete="new-password"
                aria-invalid={!!errors.password}
                {...register("password")}
              />
              {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="accept-confirm">Confirm password</Label>
              <Input
                id="accept-confirm"
                type="password"
                autoComplete="new-password"
                aria-invalid={!!errors.confirmPassword}
                {...register("confirmPassword")}
              />
              {errors.confirmPassword && (
                <p className="text-xs text-destructive">{errors.confirmPassword.message}</p>
              )}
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
