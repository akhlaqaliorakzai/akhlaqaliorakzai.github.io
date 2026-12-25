import { prisma } from "../../db/prisma.js";
import { writeAuditLog } from "../../utils/audit.js";
import type { BankInstructionsInput } from "./billing.schemas.js";

export async function listBankInstructions() {
  return prisma.bankInstructions.findMany({ orderBy: { currency: "asc" } });
}

/** One row per currency — `upsert` on the `currency` unique constraint, so re-saving the same currency updates it in place rather than creating a duplicate. Audit metadata deliberately records only the currency, never the account/IBAN/SWIFT values themselves. */
export async function upsertBankInstructions(input: BankInstructionsInput, actorUserId: string) {
  const instructions = await prisma.bankInstructions.upsert({
    where: { currency: input.currency },
    create: { ...input, updatedByUserId: actorUserId },
    update: { ...input, updatedByUserId: actorUserId },
  });

  await writeAuditLog({
    actorUserId,
    action: "BANK_INSTRUCTIONS_UPDATED",
    targetType: "BankInstructions",
    targetId: instructions.id,
    metadata: { currency: input.currency },
  });

  return instructions;
}

/** Brand-facing: only the active instructions for one specific currency — never any other currency's account details. Returns null (not an error) when nothing has been configured yet; the route surfaces this as an explicit "unavailable" message rather than a fabricated placeholder. */
export async function getBankInstructionsForCurrency(currency: string) {
  return prisma.bankInstructions.findFirst({ where: { currency, isActive: true } });
}
