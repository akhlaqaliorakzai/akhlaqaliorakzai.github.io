import { z } from "zod";

export const listCreatorsQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  countryRegion: z.string().trim().max(100).optional(),
  platform: z.enum(["X", "COINMARKETCAP", "BINANCE_SQUARE", "INSTAGRAM", "YOUTUBE"]).optional(),
  verificationStatus: z
    .enum(["PROFILE_SUBMITTED", "SELF_REPORTED", "OAUTH_CONNECTED", "OWNERSHIP_VERIFIED", "METRICS_API_VERIFIED"])
    .optional(),
  page: z.coerce.number().int().positive().max(10_000).default(1),
  pageSize: z.coerce.number().int().positive().max(50).default(20),
});

export type ListCreatorsQuery = z.infer<typeof listCreatorsQuerySchema>;
