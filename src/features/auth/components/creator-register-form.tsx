import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError } from "@/components/shared/field-error";
import { PasswordInput } from "@/components/shared/password-input";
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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="register-name">Name</Label>
          <Input
            id="register-name"
            placeholder="Jordan Lee"
            aria-invalid={!!errors.name}
            aria-required="true"
            aria-describedby={errors.name ? "register-name-error" : undefined}
            {...register("name")}
          />
          <FieldError id="register-name-error" message={errors.name?.message} />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="register-country">Country / region</Label>
          <Input
            id="register-country"
            placeholder="e.g. Canada"
            aria-invalid={!!errors.countryRegion}
            aria-required="true"
            aria-describedby={errors.countryRegion ? "register-country-error" : undefined}
            {...register("countryRegion")}
          />
          <FieldError id="register-country-error" message={errors.countryRegion?.message} />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="register-email">Email</Label>
        <Input
          id="register-email"
          type="email"
          autoComplete="username"
          placeholder="you@email.com"
          aria-invalid={!!errors.email}
          aria-required="true"
          aria-describedby={errors.email ? "register-email-error" : undefined}
          {...register("email")}
        />
        <FieldError id="register-email-error" message={errors.email?.message} />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="register-password">Password</Label>
        <PasswordInput
          id="register-password"
          autoComplete="new-password"
          aria-invalid={!!errors.password}
          aria-required="true"
          aria-describedby="register-password-error"
          {...register("password")}
        />
        <FieldError
          id="register-password-error"
          message={errors.password?.message}
          hint="At least 10 characters, with a letter and a number."
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="register-x">X profile URL</Label>
        <Input
          id="register-x"
          placeholder="https://x.com/yourhandle"
          aria-invalid={!!errors.xProfileUrl}
          aria-required="true"
          aria-describedby="register-x-error"
          {...register("xProfileUrl")}
        />
        <FieldError
          id="register-x-error"
          message={errors.xProfileUrl?.message}
          hint="Required. This is recorded as a submitted profile link — not verified yet."
        />
      </div>

      {serverError && <p className="text-sm text-destructive">{serverError}</p>}

      <Button type="submit" size="lg" disabled={isSubmitting} className="mt-2">
        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
        Create my account
      </Button>
    </form>
  );
}
