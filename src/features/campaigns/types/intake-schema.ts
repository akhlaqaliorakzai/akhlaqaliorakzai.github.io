import { z } from "zod";

export const BUDGET_RANGES = [
  "Under $5,000",
  "$5,000 – $15,000",
  "$15,000 – $50,000",
  "$50,000+",
] as const;

/**
 * Mirrors backend/src/modules/campaign-inquiries/campaign-inquiries.schemas.ts's
 * createCampaignInquirySchema exactly — field names, required/optional
 * status, and max lengths — so client-side validation can never be
 * stricter or looser than what the server actually enforces.
 *
 * `website` and `budgetRange` allow the empty string here (the natural
 * "nothing typed / nothing selected" value for a plain `<input>`/`<Select>`)
 * even though the backend treats them as genuinely optional — the empty
 * string is converted to `undefined` at submit time in
 * brand-intake-form.tsx, the same manual conversion convention already
 * used elsewhere in this codebase (e.g. admin-deliverables-panel.tsx's
 * `platform || null`), rather than a Zod transform.
 */
export const brandIntakeSchema = z.object({
  contactName: z.string().trim().min(2, "Enter your name").max(150),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(254),
  companyName: z.string().trim().min(2, "Enter your company or project name").max(150),
  website: z.union([z.string().trim().url("Enter a valid website or social link").max(2048), z.literal("")]),
  objective: z.string().trim().min(10, "Describe your campaign objective").max(500),
  budgetRange: z.union([z.enum(BUDGET_RANGES), z.literal("")]),
  details: z.string().trim().min(20, "Add a bit more detail (at least 20 characters)").max(2000),
  /**
   * Hidden honeypot field — see brand-intake-form.tsx for the actual
   * markup (visually hidden, never focusable, never part of the visible
   * tab order). A real visitor's browser never populates it; the backend
   * silently rejects any submission where it's non-empty (see
   * campaign-inquiries.service.ts#assertNotSpam) — the frontend never
   * relies on hiding it as its own security boundary, this is defense in
   * depth only.
   */
  honeypot: z.string().optional(),
});

export type BrandIntakeValues = z.infer<typeof brandIntakeSchema>;
