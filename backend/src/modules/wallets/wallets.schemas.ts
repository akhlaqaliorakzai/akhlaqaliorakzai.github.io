import { z } from "zod";

// `network` is free text, not a closed enum — BEP20 is the client's stated
// *preference*, not a confirmed restriction (see
// docs/PRODUCT_REQUIREMENTS.md §G) — see schema.prisma's Wallet model
// comment for why hardcoding a network enum would be assuming something
// not yet confirmed.
export const createWalletSchema = z.object({
  address: z.string().trim().min(10, "Enter a wallet address").max(200),
  network: z.string().trim().min(2, "Enter a network (e.g. BEP20)").max(50),
  label: z.string().trim().max(100).optional(),
  isPrimary: z.boolean().optional().default(false),
});

export type CreateWalletInput = z.infer<typeof createWalletSchema>;

// Deliberately excludes `address`/`network` — once added, a wallet's
// address is immutable; fixing a typo means removing it and adding a new
// one (two distinct, auditable events) rather than silently editing where
// a payout would go.
export const updateWalletSchema = z.object({
  label: z.string().trim().max(100).optional(),
  isPrimary: z.boolean().optional(),
});

export type UpdateWalletInput = z.infer<typeof updateWalletSchema>;

export const listWalletsQuerySchema = z.object({
  creatorProfileId: z.string().uuid().optional(),
  page: z.coerce.number().int().positive().max(10_000).default(1),
  pageSize: z.coerce.number().int().positive().max(50).default(20),
});

export type ListWalletsQuery = z.infer<typeof listWalletsQuerySchema>;
