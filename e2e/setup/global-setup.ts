import fs from "node:fs";
import { execSync } from "node:child_process";
import { request } from "@playwright/test";
import { assertE2EEnvironment } from "../helpers/database-safety";
import path from "node:path";
import {
  E2E_API_URL,
  E2E_IDENTITIES,
  AUTH_STATE_DIR,
  REPO_ROOT,
  authStatePath,
  type E2ERole,
} from "../helpers/environment";

/**
 * Runs once before any E2E test, after Playwright's `webServer` entries are
 * already up. Order: (1) fail-closed safety check, (2) idempotent identity
 * seed against the dedicated E2E database only, (3) a REAL login per role
 * through the actual /api/auth/login endpoint (CSRF dance included, same
 * as the real frontend), captured as a storageState file per role.
 */
async function loginAndSaveState(role: E2ERole): Promise<void> {
  const { email, password } = E2E_IDENTITIES[role];
  if (!password) {
    throw new Error(`No password configured for E2E role "${role}" — check backend/.env.e2e.`);
  }

  const ctx = await request.newContext({ baseURL: E2E_API_URL });
  await ctx.get("/api/health");
  const { cookies } = await ctx.storageState();
  const csrfCookie = cookies.find((c) => c.name === "csrf_token");
  if (!csrfCookie) {
    await ctx.dispose();
    throw new Error(`No csrf_token cookie issued by the E2E backend for role "${role}".`);
  }

  const res = await ctx.post("/api/auth/login", {
    headers: { "X-CSRF-Token": csrfCookie.value },
    data: { email, password, rememberMe: false },
  });
  if (!res.ok()) {
    const body = await res.text();
    await ctx.dispose();
    throw new Error(`Login failed for role "${role}" (${res.status()}): ${body}`);
  }

  await ctx.storageState({ path: authStatePath(role) });
  await ctx.dispose();
}

export default async function globalSetup(): Promise<void> {
  assertE2EEnvironment();

  fs.mkdirSync(AUTH_STATE_DIR, { recursive: true });

  // Run from backend/ specifically, so `npx dotenv` resolves backend's own
  // pinned dotenv-cli devDependency — not whatever ad-hoc package `npx`
  // would fetch if run from the repo root, which doesn't depend on it.
  execSync("npx dotenv -e .env.e2e -- npx tsx e2e-setup/seed-identities.ts", {
    cwd: path.join(REPO_ROOT, "backend"),
    stdio: "inherit",
    shell: process.platform === "win32" ? "cmd.exe" : "/bin/sh",
  });

  for (const role of Object.keys(E2E_IDENTITIES) as E2ERole[]) {
    await loginAndSaveState(role);
  }
}
