import { z } from "zod";

// Mirrors backend/src/modules/brands/brands.schemas.ts's updateBrandProfileSchema.
export const brandProfileSchema = z.object({
  companyName: z.string().trim().min(2, "Enter a company name").max(150),
  contactName: z.string().trim().min(2, "Enter a contact name").max(150),
  websiteUrl: z.string().trim().url("Enter a valid website URL").optional().or(z.literal("")),
});

export type BrandProfileFormValues = z.infer<typeof brandProfileSchema>;
