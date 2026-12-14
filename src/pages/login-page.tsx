import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Loader2, LogIn } from "lucide-react";
import { toast } from "sonner";
import { Container } from "@/components/shared/container";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/app/providers/auth-provider";
import { APP_ROUTES } from "@/constants/app-routes";
import { ROUTES } from "@/constants/routes";
import { ApiError } from "@/services/api-client";
import { loginSchema, type LoginFormValues } from "@/features/auth/types/login-schema";
import { GoogleSignInButton } from "@/features/auth/components/google-sign-in-button";
import { XSignInButton } from "@/features/auth/components/x-sign-in-button";
import { useAuthProviders } from "@/features/auth/hooks/use-auth-providers";

export default function LoginPage() {
  const { login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const providers = useAuthProviders();
  const [serverError, setServerError] = useState<string | null>(null);

  function goToPortal() {
    const redirectTo = (location.state as { from?: string } | null)?.from ?? APP_ROUTES.root;
    navigate(redirectTo, { replace: true });
  }

  async function handleGoogleCredential(idToken: string) {
    await loginWithGoogle(idToken);
    goToPortal();
  }

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({ resolver: zodResolver(loginSchema) });

  async function onSubmit(values: LoginFormValues) {
    setServerError(null);
    try {
      await login(values.email, values.password);
      goToPortal();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong. Please try again.";
      setServerError(message);
      toast.error("Couldn't sign in", { description: message });
    }
  }

  return (
    <div className="py-14 sm:py-20">
      <Container className="max-w-md">
        <Card className="flex flex-col gap-6 p-6 sm:p-8">
          <div className="text-center">
            <h1 className="text-xl font-semibold tracking-tight">Sign in</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Creators, brands, and admins all sign in here.
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="login-email">Email</Label>
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="you@email.com"
                aria-invalid={!!errors.email}
                {...register("email")}
              />
              {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="login-password">Password</Label>
              <Input
                id="login-password"
                type="password"
                autoComplete="current-password"
                aria-invalid={!!errors.password}
                {...register("password")}
              />
              {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
            </div>

            {serverError && <p className="text-sm text-destructive">{serverError}</p>}

            <Button type="submit" size="lg" disabled={isSubmitting} className="mt-2">
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
              Sign in
            </Button>
          </form>

          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-border-subtle" />
            <span className="text-xs text-muted-foreground">or continue with</span>
            <div className="h-px flex-1 bg-border-subtle" />
          </div>

          <div className="flex flex-col gap-3">
            <GoogleSignInButton
              onCredential={handleGoogleCredential}
              backendEnabled={providers?.google.enabled}
              backendReason={providers?.google.reason}
            />
            <XSignInButton reason={providers?.x.reason} />
          </div>

          <p className="text-center text-sm text-muted-foreground">
            Creator?{" "}
            <Link to={ROUTES.join} className="font-medium text-accent-violet hover:underline">
              Register here
            </Link>
            . Brands are onboarded by invitation from the Creator League team.
          </p>
        </Card>
      </Container>
    </div>
  );
}
