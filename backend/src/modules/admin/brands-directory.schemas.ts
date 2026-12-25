import { z } from "zod";

export const listBrandsQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().positive().max(10_000).default(1),
  pageSize: z.coerce.number().int().positive().max(50).default(20),
});

export type ListBrandsQuery = z.infer<typeof listBrandsQuerySchema>;
