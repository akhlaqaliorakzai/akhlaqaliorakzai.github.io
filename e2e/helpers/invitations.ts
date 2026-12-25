import path from "node:path";
import { execSync } from "node:child_process";
import type { APIRequestContext } from "@playwright/test";
import { REPO_ROOT } from "./environment";
import { apiGet } from "./api";

/**
 * E2E Task 5 — creates a real brand invitation via the actual backend
 * service (through `backend/e2e-setup/create-test-invitation.ts`, the same
 * guarded, E2E-database-only pattern every other test-data seam in this
 * suite uses), optionally backdated to already be expired. Returns the raw
 * token (needed to drive `/accept-invite/:token` in a real browser) without
 * ever persisting or logging it beyond this process's own memory.
 */
export async function createTestInvitation(
  adminCtx: APIRequestContext,
  overrides: { email: string; companyName: string; contactName: string; expired?: boolean },
): Promise<{ invitationId: string; rawToken: string }> {
  const { body } = await apiGet<{ user: { id: string } }>(adminCtx, "/api/auth/me");
  if (!body?.user.id) throw new Error("Could not resolve the admin's own user id via /api/auth/me.");

  // Argument is JSON — escape embedded double quotes so it survives
  // cmd.exe's own quoting rules once execSync wraps the whole command in
  // its shell (mirrors e2e/setup/global-setup.ts's working pattern; a bare
  // execFileSync with an args array hit EINVAL on Windows in E2E Task 2).
  const argJson = JSON.stringify({ adminUserId: body.user.id, ...overrides }).replace(/"/g, '\\"');
  const output = execSync(`npx dotenv -e .env.e2e -- npx tsx e2e-setup/create-test-invitation.ts "${argJson}"`, {
    cwd: path.join(REPO_ROOT, "backend"),
    shell: process.platform === "win32" ? "cmd.exe" : "/bin/sh",
    encoding: "utf8",
  });

  const lastLine = output.trim().split("\n").pop() ?? "";
  const parsed = JSON.parse(lastLine) as { invitationId: string; rawToken: string };
  if (!parsed.rawToken) throw new Error(`create-test-invitation.ts did not return a rawToken. Output: ${output}`);
  return parsed;
}
