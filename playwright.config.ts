import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { E2E_API_URL, E2E_BASE_URL, E2E_FRONTEND_PORT, REPO_ROOT } from "./e2e/helpers/environment";

/**
 * Creator League E2E (E2E Task 2). Runs against a fully isolated stack:
 * dedicated backend (port 4100, creator_league_e2e_test, its own storage
 * working directory) + dedicated frontend (port 5174) — see e2e/README.md.
 * Never reuses an already-running dev server, so this can never silently
 * attach to the ordinary :4000/:5173 dev stack or its database.
 */
export default defineConfig({
  testDir: "./e2e/tests",
  globalSetup: "./e2e/setup/global-setup.ts",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 1,
  workers: 1,
  reporter: [["html", { outputFolder: "playwright-report", open: "never" }], ["list"]],
  outputDir: "test-results",

  use: {
    baseURL: E2E_BASE_URL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    actionTimeout: 10_000,
    navigationTimeout: 15_000,
  },

  timeout: 30_000,
  expect: { timeout: 7_000 },

  projects: [
    {
      name: "chromium",
      // Explicit, comfortably-above-`xl:` (1280px) viewport — the default
      // "Desktop Chrome" device viewport sits close enough to that
      // breakpoint that the navbar can render its mobile layout instead.
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
  ],

  webServer: [
    {
      command:
        process.platform === "win32"
          ? "npx.cmd dotenv -e ../.env.e2e -- npx.cmd tsx ../src/server.ts"
          : "npx dotenv -e ../.env.e2e -- npx tsx ../src/server.ts",
      cwd: path.join(REPO_ROOT, "backend", ".e2e-runtime"),
      url: `${E2E_API_URL}/api/health`,
      reuseExistingServer: false,
      timeout: 30_000,
      stdout: "pipe",
      stderr: "pipe",
    },
    {
      command: `npx vite --mode e2e --port ${E2E_FRONTEND_PORT} --strictPort`,
      cwd: REPO_ROOT,
      url: E2E_BASE_URL,
      reuseExistingServer: false,
      timeout: 30_000,
      stdout: "pipe",
      stderr: "pipe",
    },
  ],
});
