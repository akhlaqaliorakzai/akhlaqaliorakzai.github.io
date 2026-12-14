import { z } from "zod";

// Mirrors backend/src/modules/creators/creators.schemas.ts's updateCreatorProfileSchema.
export const profileEditSchema = z.object({
  displayName: z.string().trim().min(2, "Name is too short").max(100),
  countryRegion: z.string().trim().min(2, "Enter your country/region").max(100),
  bio: z.string().trim().max(500, "Keep your bio under 500 characters").optional().default(""),
});

export type ProfileEditFormValues = z.infer<typeof profileEditSchema>;
