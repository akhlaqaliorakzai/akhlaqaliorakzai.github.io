import { z } from "zod";

// Mirrors backend/src/modules/auth/auth.schemas.ts — kept in sync by hand
// for now (no shared-types package across the two standalone projects yet;
// see docs/IMPLEMENTATION_ROADMAP.md).
export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .max(128, "Password is too long")
  .refine((value) => /[a-zA-Z]/.test(value) && /[0-9]/.test(value), {
    message: "Password must contain at least one letter and one number",
  });

export const registerCreatorSchema = z.object({
  name: z.string().trim().min(2, "Name is too short"),
  email: z.string().trim().email("Enter a valid email address"),
  password: passwordSchema,
  countryRegion: z.string().trim().min(2, "Enter your country/region"),
  xProfileUrl: z.string().trim().url("Enter a valid X profile URL"),
});

export type RegisterCreatorFormValues = z.infer<typeof registerCreatorSchema>;
