import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const ENV_E2E_PATH = path.join(REPO_ROOT, "backend", ".env.e2e");

/**
 * Minimal, dependency-free .env parser. Deliberately not the `dotenv`
 * package — this file is read by both Playwright's config/test process and
 * (indirectly, by convention) the backend, and avoiding a new dependency
 * keeps this safe to add without touching package.json beyond
 * @playwright/test itself.
 */
function loadEnvE2E(): Record<string, string> {
  if (!fs.existsSync(ENV_E2E_PATH)) {
    throw new Error(
      `backend/.env.e2e not found at ${ENV_E2E_PATH}. Run the E2E setup steps in e2e/README.md first.`,
    );
  }
  const raw = fs.readFileSync(ENV_E2E_PATH, "utf8");
  const vars: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;
    vars[trimmed.slice(0, idx)] = trimmed.slice(idx + 1);
  }
  return vars;
}

export const E2E_ENV = loadEnvE2E();

export const E2E_BACKEND_PORT = Number(E2E_ENV.PORT ?? 4100);
export const E2E_FRONTEND_PORT = 5174;
export const E2E_API_URL = `http://localhost:${E2E_BACKEND_PORT}`;
export const E2E_BASE_URL = `http://localhost:${E2E_FRONTEND_PORT}`;

/** Not a real, deliverable domain — every E2E identity's email ends in this. */
export const E2E_EMAIL_DOMAIN = "creatorleague-e2e.test";

export const E2E_IDENTITIES = {
  admin: { email: `admin@${E2E_EMAIL_DOMAIN}`, password: E2E_ENV.E2E_ADMIN_PASSWORD },
  brandA: { email: `brand-a@${E2E_EMAIL_DOMAIN}`, password: E2E_ENV.E2E_BRAND_A_PASSWORD },
  brandB: { email: `brand-b@${E2E_EMAIL_DOMAIN}`, password: E2E_ENV.E2E_BRAND_B_PASSWORD },
  creatorA: { email: `creator-a@${E2E_EMAIL_DOMAIN}`, password: E2E_ENV.E2E_CREATOR_A_PASSWORD },
  creatorB: { email: `creator-b@${E2E_EMAIL_DOMAIN}`, password: E2E_ENV.E2E_CREATOR_B_PASSWORD },
} as const;

export type E2ERole = keyof typeof E2E_IDENTITIES;

export const AUTH_STATE_DIR = path.join(REPO_ROOT, "e2e", ".auth");

export function authStatePath(role: E2ERole): string {
  return path.join(AUTH_STATE_DIR, `${role}.json`);
}

export { REPO_ROOT };
