import { z } from "zod";

/**
 * Deliberately does NOT include `role`, `email`, or `id` — there is no
 * field in this schema a creator could use to change their own role, even
 * if they tried. That guarantee lives here, not just in a runtime check.
 */
export const updateCreatorProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(100).optional(),
  countryRegion: z.string().trim().min(2).max(100).optional(),
  bio: z.string().trim().max(500).optional(),
});

export type UpdateCreatorProfileInput = z.infer<typeof updateCreatorProfileSchema>;
