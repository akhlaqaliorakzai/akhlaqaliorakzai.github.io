import { z } from "zod";

export const BUDGET_RANGES = [
  "Under $5,000",
  "$5,000 – $15,000",
  "$15,000 – $50,000",
  "$50,000+",
] as const;

export const AUDIENCE_SIZES = [
  "Under 5,000",
  "5,000 – 25,000",
  "25,000 – 100,000",
  "100,000+",
] as const;

export const CONTENT_CATEGORIES = [
  "DeFi",
  "NFTs",
  "Gaming",
  "AI",
  "Trading",
  "Infrastructure",
  "SocialFi",
] as const;

export const brandIntakeSchema = z.object({
  role: z.literal("brand"),
  name: z.string().min(2, "Enter your name"),
  email: z.string().email("Enter a valid email address"),
  company: z.string().min(2, "Enter your company or project name"),
  website: z.string().url("Enter a valid website or social link"),
  objective: z.string().min(10, "Describe your campaign objective"),
  budgetRange: z.enum(BUDGET_RANGES, { message: "Select a budget range" }),
  details: z.string().min(20, "Add a bit more detail (at least 20 characters)").max(800),
});

export const creatorIntakeSchema = z.object({
  role: z.literal("creator"),
  name: z.string().min(2, "Enter your name"),
  email: z.string().email("Enter a valid email address"),
  profileUrl: z.string().url("Enter a valid profile or channel URL"),
  category: z.enum(CONTENT_CATEGORIES, { message: "Select a content category" }),
  audienceSize: z.enum(AUDIENCE_SIZES, { message: "Select your audience size" }),
  details: z.string().min(10, "Tell us a bit more about your content").max(800),
});

export const campaignIntakeSchema = z.discriminatedUnion("role", [
  brandIntakeSchema,
  creatorIntakeSchema,
]);

export type BrandIntakeValues = z.infer<typeof brandIntakeSchema>;
export type CreatorIntakeValues = z.infer<typeof creatorIntakeSchema>;
export type CampaignIntakeValues = z.infer<typeof campaignIntakeSchema>;
