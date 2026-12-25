import { env, isTest } from "../src/config/env.js";

/**
 * Fails closed before any E2E setup/seed script touches the database.
 * Mirrors the existing backend/tests/setup.ts guard pattern, but checks for
 * the E2E database specifically — this script must never be reachable from
 * a misconfigured run pointed at creator_league_dev or creator_league_test.
 */
export function assertE2EDatabase(): void {
  if (!isTest) {
    throw new Error(
      "Refusing to run E2E setup: NODE_ENV is not 'test'. " +
        "Run via `dotenv -e backend/.env.e2e`, never against .env or .env.test.",
    );
  }
  if (!env.DATABASE_URL.includes("creator_league_e2e_test")) {
    throw new Error(
      `Refusing to run E2E setup: DATABASE_URL does not target creator_league_e2e_test (got a database whose name doesn't contain that string).`,
    );
  }
  if (process.env.E2E_MARKER !== "creator-league-e2e") {
    throw new Error(
      "Refusing to run E2E setup: E2E_MARKER is missing or incorrect — this does not look like backend/.env.e2e.",
    );
  }
}
