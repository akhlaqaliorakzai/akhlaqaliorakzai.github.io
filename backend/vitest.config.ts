import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    setupFiles: ["./tests/setup.ts"],
    fileParallelism: false, // tests share one Postgres database; avoid cross-file races
    // `dist/` is compiled build output that happens to include the test
    // files too (tsc has no reason to distinguish them) — without this,
    // Vitest would discover and run both the source and compiled copies of
    // every test, doubling up and racing against the same database.
    exclude: ["**/node_modules/**", "dist/**"],
  },
});
