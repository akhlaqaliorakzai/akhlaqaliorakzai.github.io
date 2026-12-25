import { z } from "zod";
import { passwordSchema } from "./register-schema";

/**
 * `requireCurrent` is false only for a Google-only account setting a
 * password for the first time (`Session.hasPassword === false`) — there's
 * nothing to verify against yet, so there's nothing to ask for. Built as a
 * function (not one static schema) because this is the one real
 * difference between "change" and "set for the first time," decided at
 * render time from the current session — see change-password-form.tsx.
 */
export function buildChangePasswordSchema(requireCurrent: boolean) {
  return z
    .object({
      currentPassword: requireCurrent
        ? z.string().min(1, "Enter your current password")
        : z.string().optional(),
      newPassword: passwordSchema,
      confirmPassword: z.string().min(1, "Re-enter your new password"),
    })
    .refine((data) => data.newPassword === data.confirmPassword, {
      message: "Passwords don't match",
      path: ["confirmPassword"],
    });
}

export type ChangePasswordFormValues = z.infer<ReturnType<typeof buildChangePasswordSchema>>;
