import type { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../middleware/error-handler.js";
import { writeAuditLog } from "../../utils/audit.js";
import type { CreateWalletInput, ListWalletsQuery, UpdateWalletInput } from "./wallets.schemas.js";

/**
 * Independent/self-custody wallet addresses only — never a private key or
 * seed phrase (there is no field anywhere in this model that could even
 * accept one; see schema.prisma's Wallet model comment and
 * docs/SECURITY_AND_PRIVACY.md §6). `verificationStatus` always stays
 * `UNVERIFIED` — nothing in this module ever sets `VERIFIED`, because the
 * verification method itself hasn't been agreed
 * (docs/OPEN_CLIENT_QUESTIONS.md §21).
 */

async function getOwnWalletOrThrow(walletId: string, creatorProfileId: string) {
  const wallet = await prisma.wallet.findUnique({ where: { id: walletId } });
  // Same response whether the wallet doesn't exist or belongs to someone
  // else — never confirms another creator's wallet id exists.
  if (!wallet || wallet.creatorProfileId !== creatorProfileId) {
    throw new HttpError(404, "Wallet not found.");
  }
  return wallet;
}

export async function listOwnWallets(creatorProfileId: string) {
  return prisma.wallet.findMany({ where: { creatorProfileId }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] });
}

export async function createWallet(creatorProfileId: string, input: CreateWalletInput, actorUserId: string) {
  try {
    const wallet = await prisma.$transaction(async (tx) => {
      if (input.isPrimary) {
        await tx.wallet.updateMany({ where: { creatorProfileId, isPrimary: true }, data: { isPrimary: false } });
      }
      return tx.wallet.create({
        data: {
          creatorProfileId,
          address: input.address,
          network: input.network,
          label: input.label,
          isPrimary: input.isPrimary,
        },
      });
    });

    await writeAuditLog({
      actorUserId,
      action: "WALLET_ADDED",
      targetType: "Wallet",
      targetId: wallet.id,
      metadata: { network: input.network },
    });

    return wallet;
  } catch (err) {
    if ((err as Prisma.PrismaClientKnownRequestError).code === "P2002") {
      throw new HttpError(409, "You've already added this address on this network.");
    }
    throw err;
  }
}

export async function updateWallet(
  walletId: string,
  creatorProfileId: string,
  input: UpdateWalletInput,
  actorUserId: string,
) {
  const existing = await getOwnWalletOrThrow(walletId, creatorProfileId);

  const wallet = await prisma.$transaction(async (tx) => {
    if (input.isPrimary) {
      await tx.wallet.updateMany({
        where: { creatorProfileId, isPrimary: true, id: { not: walletId } },
        data: { isPrimary: false },
      });
    }
    return tx.wallet.update({
      where: { id: walletId },
      data: { label: input.label, isPrimary: input.isPrimary },
    });
  });

  await writeAuditLog({
    actorUserId,
    action: "WALLET_UPDATED",
    targetType: "Wallet",
    targetId: walletId,
    metadata: { previousIsPrimary: existing.isPrimary },
  });

  return wallet;
}

export async function deleteWallet(walletId: string, creatorProfileId: string, actorUserId: string) {
  await getOwnWalletOrThrow(walletId, creatorProfileId);

  // Any Payment rows referencing this wallet keep their own record intact
  // (amount/status/description) — only the wallet link itself is cleared
  // (Payment.walletId -> onDelete: SetNull), so deleting a wallet never
  // erases financial history.
  await prisma.wallet.delete({ where: { id: walletId } });

  await writeAuditLog({ actorUserId, action: "WALLET_REMOVED", targetType: "Wallet", targetId: walletId });
}

/** Admin: read-only, needed for payout reference — never writable by admin. */
export async function listWalletsForAdmin(filters: ListWalletsQuery) {
  const where: Prisma.WalletWhereInput = filters.creatorProfileId ? { creatorProfileId: filters.creatorProfileId } : {};

  const [items, total] = await prisma.$transaction([
    prisma.wallet.findMany({
      where,
      include: { creatorProfile: { select: { id: true, displayName: true } } },
      orderBy: { createdAt: "desc" },
      skip: (filters.page - 1) * filters.pageSize,
      take: filters.pageSize,
    }),
    prisma.wallet.count({ where }),
  ]);

  return {
    items,
    page: filters.page,
    pageSize: filters.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / filters.pageSize)),
  };
}
