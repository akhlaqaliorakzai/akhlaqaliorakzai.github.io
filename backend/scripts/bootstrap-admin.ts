/**
 * Creates the FIRST admin account. Deliberately a one-off script, not an
 * HTTP endpoint — there is no "create the first admin" API route, because
 * an unauthenticated endpoint that can mint an admin account would be a
 * severe vulnerability, and an authenticated one is circular (you need an
 * admin to create an admin).
 *
 * Requires the operator to supply credentials via environment variables at
 * run time — there is no default/hardcoded password. Run via:
 *
 *   ADMIN_BOOTSTRAP_EMAIL=you@example.com ADMIN_BOOTSTRAP_PASSWORD="..." npm run bootstrap:admin
 *
 * Safe to re-run: if a user with that email already exists, it exits
 * without changes rather than overwriting anything.
 */
import { z } from "zod";
import { prisma } from "../src/db/prisma.js";
import { hashPassword } from "../src/utils/password.js";
import { passwordSchema } from "../src/modules/auth/auth.schemas.js";
import { writeAuditLog } from "../src/utils/audit.js";

const bootstrapSchema = z.object({
  ADMIN_BOOTSTRAP_EMAIL: z.string().email("ADMIN_BOOTSTRAP_EMAIL must be a valid email"),
  ADMIN_BOOTSTRAP_PASSWORD: passwordSchema,
});

async function main() {
  const parsed = bootstrapSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("Cannot bootstrap admin — missing or invalid environment variables:");
    for (const issue of parsed.error.issues) {
      console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
    }
    console.error(
      "\nSupply them at run time, e.g.:\n" +
        '  ADMIN_BOOTSTRAP_EMAIL=you@example.com ADMIN_BOOTSTRAP_PASSWORD="A-strong-pass1" npm run bootstrap:admin',
    );
    process.exitCode = 1;
    return;
  }

  const email = parsed.data.ADMIN_BOOTSTRAP_EMAIL.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`A user with email ${email} already exists (role: ${existing.role}). No changes made.`);
    return;
  }

  const passwordHash = await hashPassword(parsed.data.ADMIN_BOOTSTRAP_PASSWORD);
  const admin = await prisma.user.create({
    data: { email, passwordHash, role: "ADMIN" },
  });

  await writeAuditLog({ actorUserId: admin.id, action: "ADMIN_BOOTSTRAPPED" });

  console.log(`Admin account created for ${email}. You can now log in with this email and password.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
