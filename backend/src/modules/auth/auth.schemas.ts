import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .max(128, "Password is too long")
  .refine((value) => /[a-zA-Z]/.test(value) && /[0-9]/.test(value), {
    message: "Password must contain at least one letter and one number",
  });

const optionalPlatform = z.enum(["COINMARKETCAP", "BINANCE_SQUARE", "INSTAGRAM", "YOUTUBE"]);

export const registerCreatorSchema = z.object({
  name: z.string().trim().min(2, "Name is too short").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: passwordSchema,
  countryRegion: z.string().trim().min(2, "Enter your country/region").max(100),
  xProfileUrl: z.string().trim().url("Enter a valid X profile URL"),
  optionalSocialAccounts: z
    .array(
      z.object({
        platform: optionalPlatform,
        profileUrl: z.string().trim().url("Enter a valid profile URL"),
      }),
    )
    .max(4, "At most one URL per optional platform")
    .refine(
      (accounts) => new Set(accounts.map((a) => a.platform)).size === accounts.length,
      "Each optional platform can only be listed once",
    )
    .optional()
    .default([]),
});

export type RegisterCreatorInput = z.infer<typeof registerCreatorSchema>;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const googleSignInSchema = z.object({
  idToken: z.string().min(10, "Missing Google ID token"),
});

export type GoogleSignInInput = z.infer<typeof googleSignInSchema>;
