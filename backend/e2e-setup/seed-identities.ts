import { assertE2EDatabase } from "./db-guard.js";

assertE2EDatabase();

import { prisma } from "../src/db/prisma.js";
import { hashPassword } from "../src/utils/password.js";
import { registerCreator } from "../src/modules/auth/auth.service.js";
import { createBrandInvitation, acceptBrandInvitation } from "../src/modules/admin/invitations.service.js";

/**
 * Fixed, clearly-marked E2E identities (E2E Task 2). Idempotent — safe to
 * re-run against the same creator_league_e2e_test database; each identity
 * is only created if it doesn't already exist. Passwords come from
 * backend/.env.e2e (E2E_*_PASSWORD), never hardcoded here or logged.
 */
const E2E_EMAIL_DOMAIN = "creatorleague-e2e.test"; // not a real, deliverable domain

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var for seeding: ${name}`);
  return value;
}

async function ensureAdmin() {
  const email = `admin@${E2E_EMAIL_DOMAIN}`;
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return existing;

  // No HTTP path creates Admins, by design (see require-auth/role docs) —
  // this direct insert mirrors backend/tests/helpers.ts's createAdminDirectly().
  const passwordHash = await hashPassword(requireEnv("E2E_ADMIN_PASSWORD"));
  return prisma.user.create({ data: { email, passwordHash, role: "ADMIN" } });
}

async function ensureBrand(label: "A" | "B", adminUserId: string) {
  const email = `brand-${label.toLowerCase()}@${E2E_EMAIL_DOMAIN}`;
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return existing;

  // Real invitation -> real acceptance, through the actual service
  // functions — not a raw row insert — so the seeded Brand account went
  // through exactly the same code path a real invited brand would.
  const { rawToken } = await createBrandInvitation(adminUserId, {
    email,
    companyName: `E2E Brand ${label}`,
    contactName: `E2E Contact ${label}`,
  });
  const passwordEnvKey = label === "A" ? "E2E_BRAND_A_PASSWORD" : "E2E_BRAND_B_PASSWORD";
  await acceptBrandInvitation(rawToken, requireEnv(passwordEnvKey));
  return prisma.user.findUniqueOrThrow({ where: { email } });
}

async function ensureCreator(label: "A" | "B") {
  const email = `creator-${label.toLowerCase()}@${E2E_EMAIL_DOMAIN}`;
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return existing;

  const passwordEnvKey = label === "A" ? "E2E_CREATOR_A_PASSWORD" : "E2E_CREATOR_B_PASSWORD";
  await registerCreator({
    name: `E2E Creator ${label}`,
    email,
    password: requireEnv(passwordEnvKey),
    countryRegion: "Canada",
    xProfileUrl: `https://x.com/e2e_creator_${label.toLowerCase()}`,
    optionalSocialAccounts: [],
  });
  return prisma.user.findUniqueOrThrow({ where: { email } });
}

(async () => {
  const admin = await ensureAdmin();
  await ensureBrand("A", admin.id);
  await ensureBrand("B", admin.id);
  await ensureCreator("A");
  await ensureCreator("B");
  console.log("E2E identities ready: admin, brandA, brandB, creatorA, creatorB");
  await prisma.$disconnect();
})().catch(async (err) => {
  console.error("SEED_FAILED:", err.message);
  await prisma.$disconnect();
  process.exit(1);
});
