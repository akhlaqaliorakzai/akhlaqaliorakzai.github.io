import { z } from "zod";

/** No `role`/`email`/`id` field here either — same guarantee as creators. */
export const updateBrandProfileSchema = z.object({
  companyName: z.string().trim().min(2).max(150).optional(),
  contactName: z.string().trim().min(2).max(150).optional(),
  websiteUrl: z.string().trim().url().optional().or(z.literal("")),
});

export type UpdateBrandProfileInput = z.infer<typeof updateBrandProfileSchema>;
