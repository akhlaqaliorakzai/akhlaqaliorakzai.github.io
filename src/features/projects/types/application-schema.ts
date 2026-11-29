import { z } from "zod";

export const applicationSchema = z.object({
  name: z.string().min(2, "Enter your full name"),
  email: z.string().email("Enter a valid email address"),
  profileUrl: z.string().url("Enter a valid profile or channel URL"),
  pitch: z
    .string()
    .min(20, "Tell the team a bit more (at least 20 characters)")
    .max(600, "Keep it under 600 characters"),
});

export type ApplicationFormValues = z.infer<typeof applicationSchema>;
