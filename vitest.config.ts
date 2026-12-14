import { defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config";

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: "jsdom",
      setupFiles: ["./src/test/setup.ts"],
      // `backend/` is a wholly separate Node project with its own Vitest
      // config, env, and database — it must never be picked up by this
      // (frontend) test run, or the two suites race against the same
      // backend test database and fail unpredictably.
      exclude: ["**/node_modules/**", "backend/**"],
    },
  }),
);
