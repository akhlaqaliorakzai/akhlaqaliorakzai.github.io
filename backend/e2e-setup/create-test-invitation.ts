import { assertE2EDatabase } from "./db-guard.js";

assertE2EDatabase();

import { prisma } from "../src/db/prisma.js";
import { createBrandInvitation } from "../src/modules/admin/invitations.service.js";

/**
 * E2E Task 5 test-only seam: creates a real brand invitation through the
 * actual `createBrandInvitation` service function (same token generation/
 * hashing as production), then optionally backdates `expiresAt` directly
 * via Prisma for deterministic expiry testing. This is the smallest safe
 * solution for testing a real 7-day TTL without an arbitrary sleep or any
 * change to application code — the only direct-DB write is overwriting a
 * timestamp column on a row this same script just created through the
 * real service, guarded by the same assertE2EDatabase() check every other
 * E2E setup script uses. Never touches tokenHash, status transitions, or
 * any other invitation semantics.
 *
 * Usage: tsx create-test-invitation.ts '{"adminUserId":"...","email":"...","companyName":"...","contactName":"...","expired":true}'
 */
async function main() {
  const argJson = process.argv[2];
  if (!argJson) throw new Error("Missing JSON argument.");
  const args = JSON.parse(argJson) as {
    adminUserId: string;
    email: string;
    companyName: string;
    contactName: string;
    expired?: boolean;
  };

  const { invitation, rawToken } = await createBrandInvitation(args.adminUserId, {
    email: args.email,
    companyName: args.companyName,
    contactName: args.contactName,
  });

  if (args.expired) {
    await prisma.brandInvitation.update({
      where: { id: invitation.id },
      data: { expiresAt: new Date(Date.now() - 60_000) }, // 1 minute in the past
    });
  }

  // The ONLY stdout line a caller should parse — deliberately the last
  // thing printed, never mixed with any other log output.
  console.log(JSON.stringify({ invitationId: invitation.id, rawToken }));
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error("CREATE_TEST_INVITATION_FAILED:", err.message);
  await prisma.$disconnect();
  process.exit(1);
});
