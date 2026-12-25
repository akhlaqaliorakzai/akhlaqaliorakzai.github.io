import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError } from "@/components/shared/field-error";
import { ApiError } from "@/services/api-client";
import { useAuth } from "@/app/providers/auth-provider";
import { buildChangePasswordSchema, type ChangePasswordFormValues } from "@/features/auth/types/change-password-schema";

/**
 * Shared across Creator, Brand, and Admin — one backend route
 * (`POST /api/auth/change-password`), no role-specific logic here at all.
 * `session.hasPassword` (false only for a Google-only Creator who's never
 * set one) decides whether this reads as "Change password" or "Set a
 * password" — same component, same validation, just different copy and
 * whether the current-password field is required.
 */
export function ChangePasswordForm() {
  const { session, changePassword } = useAuth();
  const hasPassword = session?.hasPassword ?? true;
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(buildChangePasswordSchema(hasPassword)),
  });

  async function onSubmit(values: ChangePasswordFormValues) {
    setServerError(null);
    try {
      await changePassword(values.newPassword, values.currentPassword);
      reset();
      toast.success(hasPassword ? "Password changed" : "Password set", {
        description: hasPassword
          ? "You've been kept signed in here; any other signed-in device has been signed out."
          : "You can now sign in with email and password too.",
      });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Couldn't update your password.";
      setServerError(message);
      toast.error("Couldn't update your password", { description: message });
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <KeyRound className="h-4 w-4 text-muted-foreground" />
          {hasPassword ? "Change password" : "Set a password"}
        </h2>
        {!hasPassword && (
          <p className="mt-1 text-sm text-muted-foreground">
            Your account was created with Google and has no password yet. Setting one lets you
            also sign in with email and password.
          </p>
        )}
      </div>

      {hasPassword && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="change-password-current">Current password</Label>
          <Input
            id="change-password-current"
            type="password"
            autoComplete="current-password"
            aria-invalid={!!errors.currentPassword}
            aria-required="true"
            aria-describedby={errors.currentPassword ? "change-password-current-error" : undefined}
            {...register("currentPassword")}
          />
          <FieldError id="change-password-current-error" message={errors.currentPassword?.message} />
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="change-password-new">New password</Label>
        <Input
          id="change-password-new"
          type="password"
          autoComplete="new-password"
          aria-invalid={!!errors.newPassword}
          aria-required="true"
          aria-describedby="change-password-new-error"
          {...register("newPassword")}
        />
        <FieldError
          id="change-password-new-error"
          message={errors.newPassword?.message}
          hint="At least 10 characters, with a letter and a number."
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="change-password-confirm">Confirm new password</Label>
        <Input
          id="change-password-confirm"
          type="password"
          autoComplete="new-password"
          aria-invalid={!!errors.confirmPassword}
          aria-required="true"
          aria-describedby={errors.confirmPassword ? "change-password-confirm-error" : undefined}
          {...register("confirmPassword")}
        />
        <FieldError id="change-password-confirm-error" message={errors.confirmPassword?.message} />
      </div>

      {serverError && <p className="text-sm text-destructive">{serverError}</p>}

      <Button type="submit" size="md" disabled={isSubmitting} className="w-fit">
        {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
        {hasPassword ? "Update password" : "Set password"}
      </Button>
    </form>
  );
}
