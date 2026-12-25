import { E2E_ENV } from "./environment";

/**
 * Independent, Playwright-side safety check — deliberately separate from
 * (and in addition to) backend/e2e-setup/db-guard.ts's own guard, which runs
 * inside the backend process itself. Defense in depth: even if this file's
 * assumptions about backend/.env.e2e's shape are ever wrong, the backend's
 * own guard still fails closed independently, and vice versa.
 *
 * Call this before anything that could touch E2E data (global setup, seed
 * invocation, any future cleanup helper).
 */
export function assertE2EEnvironment(): void {
  if (E2E_ENV.NODE_ENV !== "test") {
    throw new Error(
      `backend/.env.e2e must set NODE_ENV=test (got ${JSON.stringify(E2E_ENV.NODE_ENV)}). Refusing to proceed.`,
    );
  }

  const dbUrl = E2E_ENV.DATABASE_URL ?? "";
  if (!dbUrl.includes("creator_league_e2e_test")) {
    throw new Error(
      "backend/.env.e2e DATABASE_URL does not target creator_league_e2e_test. Refusing to proceed.",
    );
  }
  if (dbUrl.includes("creator_league_dev") || /creator_league_test(?!_)/.test(dbUrl)) {
    throw new Error(
      "backend/.env.e2e DATABASE_URL looks like it also matches the dev or existing test database name. Refusing to proceed.",
    );
  }

  if (E2E_ENV.E2E_MARKER !== "creator-league-e2e") {
    throw new Error("backend/.env.e2e is missing its E2E_MARKER. Refusing to proceed.");
  }
}
