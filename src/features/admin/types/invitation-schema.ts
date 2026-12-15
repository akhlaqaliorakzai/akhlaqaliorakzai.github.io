import { z } from "zod";

export const createInvitationSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  companyName: z.string().trim().min(2, "Enter a company name").max(150),
  contactName: z.string().trim().min(2, "Enter a contact name").max(150),
});

export type CreateInvitationFormValues = z.infer<typeof createInvitationSchema>;
