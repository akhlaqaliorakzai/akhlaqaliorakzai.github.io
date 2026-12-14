import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/app/providers/auth-provider";
import { APP_ROUTES } from "@/constants/app-routes";
import { ApiError } from "@/services/api-client";
import {
  registerCreatorSchema,
  type RegisterCreatorFormValues,
} from "@/features/auth/types/register-schema";

export function CreatorRegisterForm() {
  const { register: registerCreator } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterCreatorFormValues>({ resolver: zodResolver(registerCreatorSchema) });

  async function onSubmit(values: RegisterCreatorFormValues) {
    setServerError(null);
    try {
      await registerCreator(values);
      toast.success("Welcome to Creator League");
      navigate(APP_ROUTES.creator.root, { replace: true });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Something went wrong. Please try again.";
      setServerError(message);
      toast.error("Couldn't create your account", { description: message });
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="register-name">Name</Label>
        <Input id="register-name" placeholder="Jordan Lee" aria-invalid={!!errors.name} {...register("name")} />
        {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="register-email">Email</Label>
        <Input
          id="register-email"
          type="email"
          autoComplete="email"
          placeholder="you@email.com"
          aria-invalid={!!errors.email}
          {...register("email")}
        />
        {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="register-password">Password</Label>
        <Input
          id="register-password"
          type="password"
          autoComplete="new-password"
          aria-invalid={!!errors.password}
          {...register("password")}
        />
        {errors.password ? (
          <p className="text-xs text-destructive">{errors.password.message}</p>
        ) : (
          <p className="text-xs text-muted-foreground">At least 10 characters, with a letter and a number.</p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="register-country">Country / region</Label>
        <Input
          id="register-country"
          placeholder="e.g. Canada"
          aria-invalid={!!errors.countryRegion}
          {...register("countryRegion")}
        />
        {errors.countryRegion && <p className="text-xs text-destructive">{errors.countryRegion.message}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="register-x">X profile URL</Label>
        <Input
          id="register-x"
          placeholder="https://x.com/yourhandle"
          aria-invalid={!!errors.xProfileUrl}
          {...register("xProfileUrl")}
        />
        {errors.xProfileUrl ? (
          <p className="text-xs text-destructive">{errors.xProfileUrl.message}</p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Required. This is recorded as a submitted profile link — not verified yet.
          </p>
        )}
      </div>

      {serverError && <p className="text-sm text-destructive">{serverError}</p>}

      <Button type="submit" size="lg" disabled={isSubmitting} className="mt-2">
        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
        Create my account
      </Button>
    </form>
  );
}
